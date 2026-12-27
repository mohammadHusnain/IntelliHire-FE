// Private messages between members who share a community. A conversation belongs to its two people only; the
// community team cannot read it. Blocking is here too. Live delivery arrives over the community WebSocket.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Ban, Loader2, Send } from "lucide-react";
import { EmptyState, PageHeader, PageState } from "@/components/app/primitives";
import { ErrorPanel, InlineError } from "@/components/community/communityParts";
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
    <div>
      <PageHeader title="Messages" subtitle="Talk one to one with people who share a community with you. Only the two of you can read a conversation." />
      {threads?.length === 0 && !threadId ? (
        <aside aria-label="Conversations">
          <EmptyState title="No conversations yet" message="Open a member's profile in one of your communities and send them a message." action={<Link to="/candidate/communities" className="btn-secondary">Your communities</Link>} />
        </aside>
      ) : (
        <div className="surface grid h-[clamp(420px,calc(100dvh-240px),760px)] overflow-hidden md:grid-cols-[280px_minmax(0,1fr)] lg:grid-cols-[320px_minmax(0,1fr)]">
          <aside aria-label="Conversations" className={`min-h-0 overflow-y-auto md:border-r md:border-[var(--line)] ${threadId ? "hidden md:block" : ""}`}>
            {threads === null ? <p role="status" className="flex items-center justify-center gap-2 p-10 text-[14px] text-stone-500"><Loader2 size={18} aria-hidden className="animate-spin" /> Loading conversations</p> : (
              <ul className="divide-y divide-[var(--line)]">
                {threads.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => open(t.id)}
                      aria-current={t.id === threadId ? "true" : undefined}
                      className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors focus-visible:!outline-offset-[-2px] ${t.id === threadId ? "bg-stone-100" : "hover:bg-stone-50"}`}
                    >
                      <PersonAvatar person={t.other} size={40} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[14px] font-medium leading-5 text-ink">{t.other.fullName}</span>
                          <span className="shrink-0 text-[12px] text-stone-500">{ago(t.lastMessageAt)}</span>
                        </span>
                        <span className={`block truncate text-[13px] leading-5 ${t.unread > 0 ? "font-medium text-ink" : "text-stone-500"}`}>{t.lastMessage?.body}</span>
                      </span>
                      {t.unread > 0 && <span className="min-w-[20px] rounded-full bg-brand px-1.5 text-center text-[12px] font-semibold leading-5 text-ink" aria-label={`${t.unread} unread`}>{t.unread}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>

          <section className={`min-h-0 min-w-0 ${threadId ? "" : "hidden md:block"}`} aria-label="Conversation">
            {threadId ? (
              <Conversation key={threadId} threadId={threadId} summary={current} bus={bus} onBack={() => open("")} onChanged={loadThreads} />
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                <h2 className="text-[16px] font-semibold text-ink">Choose a conversation</h2>
                <p className="mt-1 text-[14px] text-stone-500">Your messages appear here.</p>
              </div>
            )}
          </section>
        </div>
      )}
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
    <div className="flex h-full flex-col">
      <header className="flex min-h-[64px] items-center gap-3 border-b border-[var(--line)] px-4 py-2">
        <button type="button" onClick={onBack} aria-label="Back to conversations" className="icon-btn -ml-2 flex h-11 w-11 items-center justify-center rounded-xl text-ink hover:bg-stone-100 md:hidden"><ArrowLeft size={20} /></button>
        {other && <PersonAvatar person={other} size={36} />}
        <p className="min-w-0 flex-1 truncate text-[16px] font-semibold text-ink">{other?.fullName || "Conversation"}</p>
        {other && <button type="button" onClick={toggleBlock} className="btn-ghost"><Ban size={16} /> {blocked ? "Unblock" : "Block"}</button>}
      </header>
      <div ref={box} onScroll={() => { const el = box.current; if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-4" aria-live="polite">
        {rows === null && !error && <PageState title="Loading messages" className="!border-0" />}
        {hasMore && <button type="button" onClick={older} className="quiet-link mx-auto mb-4 block">Load earlier messages</button>}
        {rows?.map((m) => {
          const theirs = other && m.senderId === other.id;
          return (
            <div key={m.id} className={`flex ${theirs ? "justify-start" : "justify-end"}`}>
              <div className={`max-w-[min(80%,560px)] rounded-2xl px-4 py-2.5 ${theirs ? "bg-stone-100 text-ink" : "bg-ink text-white"}`}>
                <p className="whitespace-pre-line text-[14px] leading-6 [overflow-wrap:anywhere]">{m.body}</p>
                <p className={`text-[12px] leading-4 ${theirs ? "text-stone-500" : "text-white/70"}`}>{ago(m.createdAt)}</p>
              </div>
            </div>
          );
        })}
      </div>
      {error && <div className="px-4 pb-3"><InlineError message={error} /></div>}
      {canMessage ? (
        <form onSubmit={send} className="flex items-end gap-2 border-t border-[var(--line)] p-3" aria-label="Send a private message">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }}
            rows={1}
            maxLength={2000}
            aria-label="Message"
            placeholder="Write a message"
            className="field !h-auto min-h-[var(--btn-h)] flex-1 resize-none py-2"
          />
          <button type="submit" disabled={busy || !text.trim()} aria-label="Send message" className="btn-primary w-[var(--btn-h)] shrink-0 !px-0">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          </button>
        </form>
      ) : (
        <p className="border-t border-[var(--line)] p-4 text-[14px] leading-6 text-stone-600">You can read this conversation, but you cannot send more messages: you no longer share a community, or one of you blocked the other.</p>
      )}
    </div>
  );
}
