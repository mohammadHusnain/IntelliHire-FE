// Private messages between members who share a community. A conversation belongs to its two people only; the
// community team cannot read it. Blocking is here too. Live delivery arrives over the community WebSocket.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Ban, Loader2, MessageSquare, Send } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/app/primitives";
import { ErrorPanel, InlineError, Loading } from "@/components/community/communityParts";
import { createHubBus } from "@/components/community/hub/HubContext";
import { PersonAvatar } from "@/components/community/hub/parts";
import { directMessagesApi } from "@/api/communityHubApi";
import { useCommunityLive } from "@/hooks/useCommunityLive";
import { camel, ago, hubErrorText, prependOlder, upsert } from "@/lib/communityHub";
import { toast } from "@/store/toastStore";

const POLL_MS = 20000;

export default function CommunityMessagesPage() {
  const [params, setParams] = useSearchParams();
  const threadId = params.get("thread") || "";
  const [threads, setThreads] = useState(null);
  const [error, setError] = useState("");
  const bus = useMemo(() => createHubBus(), []); // carries live and polled updates to the open conversation

  const [listVersion, setListVersion] = useState(0);
  const loadThreads = useCallback(() => setListVersion((v) => v + 1), []);

  useEffect(() => {
    let live = true;
    directMessagesApi
      .threads()
      .then((page) => {
        if (!live) return;
        setThreads(page.results);
        setError("");
      })
      .catch((e) => live && setError(hubErrorText(e)));
    return () => {
      live = false;
    };
  }, [listVersion]);

  const live = useCommunityLive((message) => {
    if (message.event !== "dm.message") return;
    bus.publish({ event: "dm.message", data: camel(message.data) });
    loadThreads();
  });

  useEffect(() => {
    if (live.state === "live") return undefined;
    const timer = setInterval(() => {
      loadThreads();
      bus.publish({ event: "poll", data: {} });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [live.state, loadThreads, bus]);

  const open = (id) => setParams(id ? { thread: id } : {}, { replace: false });
  const current = threads?.find((t) => t.id === threadId) || null;

  if (error && !threads) return <ErrorPanel message={error} onRetry={loadThreads} />;

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Talent communities" title={<>Private <em>messages</em></>} subtitle="Talk one to one with people who share a community with you. Only the two of you can read a conversation." />
      <div className="grid gap-4 md:grid-cols-[300px_1fr]">
        <aside aria-label="Conversations" className={`${threadId ? "hidden md:block" : ""}`}>
          {threads === null ? (
            <Loading label="Loading conversations" />
          ) : threads.length === 0 && !threadId ? (
            <EmptyState icon={MessageSquare} title="No conversations yet" message="Open a member's profile in one of your communities and send them a message." action={<Link to="/candidate/communities" className="btn-secondary">Your communities</Link>} />
          ) : (
            <ul className="space-y-1.5">
              {threads.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => open(t.id)}
                    aria-current={t.id === threadId ? "true" : undefined}
                    className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left ${t.id === threadId ? "border-ink bg-white" : "border-[var(--line)] bg-white hover:bg-stone-50"}`}
                  >
                    <PersonAvatar person={t.other} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13.5px] font-semibold text-ink">{t.other.fullName}</span>
                        <span className="shrink-0 text-[11px] text-stone-400">{ago(t.lastMessageAt)}</span>
                      </span>
                      <span className="block truncate text-[12px] text-stone-500">{t.lastMessage?.body}</span>
                    </span>
                    {t.unread > 0 && <span className="rounded-full bg-brand px-1.5 text-[11px] font-semibold text-white" aria-label={`${t.unread} unread`}>{t.unread}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className={`${threadId ? "" : "hidden md:block"}`} aria-label="Conversation">
          {threadId ? (
            <Conversation key={threadId} threadId={threadId} summary={current} bus={bus} onBack={() => open("")} onChanged={loadThreads} />
          ) : (
            <EmptyState icon={MessageSquare} title="Choose a conversation" message="Your messages appear here." />
          )}
        </section>
      </div>
    </div>
  );
}

function Conversation({ threadId, summary, bus, onBack, onChanged }) {
  const [rows, setRows] = useState(null);
  const [other, setOther] = useState(summary?.other || null);
  const [canMessage, setCanMessage] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const box = useRef(null);
  const stick = useRef(true);
  const anchor = useRef(null);

  useEffect(() => {
    let live = true;
    directMessagesApi
      .messages(threadId)
      .then((page) => {
        if (!live) return;
        setRows(page.results);
        setHasMore(page.hasMore);
        setOther(page.other);
        setCanMessage(page.canMessage);
        setError("");
        stick.current = true;
        directMessagesApi.markRead(threadId).then(onChanged).catch(() => {});
      })
      .catch((e) => live && setError(e.status === 404 ? "This conversation does not exist." : hubErrorText(e)));
    return () => {
      live = false;
    };
    // onChanged only refreshes the list; loading once per conversation is what is wanted
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId]);

  // who I have blocked, so the button says the right thing
  useEffect(() => {
    if (!other?.id) return;
    let live = true;
    directMessagesApi.blocked().then((list) => live && setBlocked(list.some((p) => p.id === other.id))).catch(() => {});
    return () => {
      live = false;
    };
  }, [other?.id]);

  useEffect(
    () =>
      bus.subscribe(({ event, data }) => {
        if (event === "poll") {
          directMessagesApi.messages(threadId).then((page) => setRows((cur) => page.results.reduce((acc, m) => upsert(acc, m), cur || []))).catch(() => {});
        } else if (event === "dm.message" && data.threadId === threadId && data.message) {
          setRows((cur) => (cur ? upsert(cur, data.message) : cur));
          directMessagesApi.markRead(threadId).then(onChanged).catch(() => {});
        }
      }),
    [bus, threadId, onChanged],
  );

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (anchor.current != null) {
      el.scrollTop = el.scrollHeight - anchor.current;
      anchor.current = null;
    } else if (stick.current) el.scrollTop = el.scrollHeight;
  }, [rows]);

  const older = async () => {
    try {
      const page = await directMessagesApi.messages(threadId, { before: rows[0].id });
      anchor.current = box.current?.scrollHeight ?? 0;
      stick.current = false;
      setRows((cur) => prependOlder(cur, page.results));
      setHasMore(page.hasMore);
    } catch (e) {
      setError(hubErrorText(e));
    }
  };

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError("");
    try {
      const message = await directMessagesApi.send(threadId, text.trim());
      stick.current = true;
      setRows((cur) => upsert(cur || [], message));
      setText("");
      onChanged();
    } catch (e2) {
      setError(hubErrorText(e2));
      if (e2.code === "blocked" || e2.code === "no_shared_community") setCanMessage(false);
    } finally {
      setBusy(false);
    }
  };

  const toggleBlock = async () => {
    try {
      if (blocked) await directMessagesApi.unblock(other.id);
      else await directMessagesApi.block(other.id);
      setBlocked(!blocked);
      setCanMessage(blocked);
      toast({ title: blocked ? "Unblocked" : "Blocked" });
    } catch (e) {
      setError(hubErrorText(e));
    }
  };

  return (
    <div className="flex h-[min(70vh,640px)] flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
      <header className="flex items-center gap-3 border-b border-[var(--line)] px-3 py-2.5">
        <button type="button" onClick={onBack} className="text-[12.5px] font-semibold text-brand md:hidden">Back</button>
        {other && <PersonAvatar person={other} size={34} />}
        <p className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">{other?.fullName || "Conversation"}</p>
        {other && (
          <button type="button" onClick={toggleBlock} className="flex items-center gap-1.5 text-[12px] font-semibold text-stone-500 hover:text-red-700">
            <Ban size={14} /> {blocked ? "Unblock" : "Block"}
          </button>
        )}
      </header>
      <div ref={box} onScroll={() => { const el = box.current; if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }} className="flex-1 space-y-2 overflow-y-auto px-3 py-3" aria-live="polite">
        {rows === null && !error && <Loading label="Loading messages" />}
        {hasMore && <button type="button" onClick={older} className="mx-auto block text-[12.5px] font-semibold text-brand hover:underline">Load earlier messages</button>}
        {rows?.map((m) => {
          const theirs = other && m.senderId === other.id;
          return (
            <div key={m.id} className={`flex ${theirs ? "justify-start" : "justify-end"}`}>
              <div className={`max-w-[80%] rounded-2xl px-3 py-2 ${theirs ? "bg-stone-100 text-stone-800" : "bg-brand text-white"}`}>
                <p className="whitespace-pre-line break-words text-[13.5px] leading-relaxed">{m.body}</p>
                <p className={`mt-0.5 text-[10.5px] ${theirs ? "text-stone-400" : "text-white/70"}`}>{ago(m.createdAt)}</p>
              </div>
            </div>
          );
        })}
      </div>
      {error && <div className="px-3"><InlineError message={error} /></div>}
      {canMessage ? (
        <form onSubmit={send} className="flex gap-2 border-t border-[var(--line)] p-3" aria-label="Send a private message">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }}
            rows={1}
            maxLength={2000}
            aria-label="Message"
            placeholder="Write a message"
            className="field !h-auto min-h-[40px] flex-1 py-2"
          />
          <button type="submit" disabled={busy || !text.trim()} aria-label="Send message" className="btn-primary !h-10 shrink-0 disabled:opacity-50">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
          </button>
        </form>
      ) : (
        <p className="border-t border-[var(--line)] p-3 text-[12.5px] text-stone-500">You can read this conversation, but you cannot send more messages: you no longer share a community, or one of you blocked the other.</p>
      )}
    </div>
  );
}
