// The group chat of a community: one room, newest at the bottom, earlier messages on request, live delivery.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { ActionMenu, EmptyState } from "@/components/app/primitives";
import { InlineError, Loading } from "@/components/community/communityParts";
import { communityHubApi } from "@/api/communityHubApi";
import { ago, hubErrorText, prependOlder, upsert, withoutId } from "@/lib/communityHub";
import { useDebounced } from "@/hooks/useDebounced";
import { useHub, useHubEvents } from "./HubContext";
import ContentDialog from "./ContentDialog";
import { PersonAvatar, PersonName } from "./parts";
import WriteBar from "./WriteBar";

/** The same person going on within five minutes: their name is not said again. */
const goesOn = (before, m) => Boolean(before?.sender && before.sender.id === m.sender?.id && !m.replyTo && new Date(m.createdAt) - new Date(before.createdAt) < 5 * 60000);

export default function ChatPanel({ onRead }) {
  const { communityId, me, isTeam, canWrite, openProfile } = useHub();
  const [rows, setRows] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [mentions, setMentions] = useState([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [dialog, setDialog] = useState(null);
  const q = useDebounced(search);
  const box = useRef(null);
  const stick = useRef(true);
  const anchor = useRef(null);

  // the parent hands a new function every render; keeping it in a ref stops a re-render from reloading the room
  const onReadRef = useRef(onRead);
  useEffect(() => {
    onReadRef.current = onRead;
  });
  const markRead = useCallback(() => {
    communityHubApi.markChatRead(communityId).then(() => onReadRef.current?.()).catch(() => {});
  }, [communityId]);

  const [version, setVersion] = useState(0);
  const load = () => setVersion((v) => v + 1);

  useEffect(() => {
    let live = true;
    communityHubApi
      .chat(communityId, { q })
      .then((page) => {
        if (!live) return;
        setRows(page.results);
        setHasMore(page.hasMore);
        setError("");
        stick.current = true;
        if (!q) markRead();
      })
      .catch((e) => live && setError(hubErrorText(e)));
    return () => {
      live = false;
    };
  }, [communityId, q, version, markRead]);

  useHubEvents(({ event, data }) => {
    if (q) return; // a search result is a snapshot
    if (event === "chat.message" && data.message) {
      setRows((current) => (current ? upsert(current, data.message) : current));
      if (data.message.sender?.id !== me.userId) markRead();
    } else if (event === "chat.removed") {
      setRows((current) => (current ? withoutId(current, data.messageId) : current));
    } else if (event === "poll") {
      // not live: look for anything new without moving the reader
      communityHubApi.chat(communityId, {}).then((page) => setRows((current) => page.results.reduce((acc, m) => upsert(acc, m), current || []))).catch(() => {});
    }
  });

  // keep the newest message in view, unless the reader scrolled up to read; after loading older ones keep their place
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (anchor.current != null) {
      el.scrollTop = el.scrollHeight - anchor.current;
      anchor.current = null;
    } else if (stick.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [rows]);

  const onScroll = () => {
    const el = box.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const older = async () => {
    if (!rows?.length) return;
    try {
      const page = await communityHubApi.chat(communityId, { before: rows[0].id, q });
      anchor.current = box.current?.scrollHeight ?? 0;
      stick.current = false;
      setRows((current) => prependOlder(current, page.results));
      setHasMore(page.hasMore);
    } catch (e) {
      setError(hubErrorText(e));
    }
  };

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setProblem("");
    try {
      const message = await communityHubApi.sendChat(communityId, { body: text.trim(), replyTo: replyTo?.id || null, mentions: mentions.map((m) => m.id) });
      stick.current = true;
      setRows((current) => upsert(current || [], message));
      setText("");
      setReplyTo(null);
      setMentions([]);
    } catch (e2) {
      setProblem(hubErrorText(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Group chat" className="surface flex h-[clamp(440px,calc(100dvh-300px),760px)] flex-col overflow-hidden">
      <div className="flex min-h-[60px] items-center gap-2 border-b border-[var(--line)] py-2 pl-4 pr-2 sm:pl-5">
        {searching ? (
          <>
            <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search the chat" placeholder="Search messages or people" className="field flex-1" />
            <button type="button" aria-label="Close search" onClick={() => { setSearch(""); setSearching(false); }} className="btn-icon"><X size={18} /></button>
          </>
        ) : (
          <>
            <h2 className="min-w-0 flex-1 truncate text-[16px] font-semibold text-ink">{me.community.name} chat</h2>
            <button type="button" aria-label="Search the chat" onClick={() => setSearching(true)} className="btn-icon"><Search size={18} /></button>
          </>
        )}
      </div>

      <div ref={box} onScroll={onScroll} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-5" aria-live="polite">
        {rows === null && !error && <Loading label="Loading the chat" />}
        {error && <InlineError message={error} onRetry={load} />}
        {hasMore && <button type="button" onClick={older} className="quiet-link mx-auto mb-4">Load earlier messages</button>}
        {rows?.length === 0 && (
          <EmptyState className="flex-1 !border-0" title={q ? "No messages match" : "No messages yet"} message={q ? "Try a different word or name." : "Say hello. Everyone in the community can read this chat."} />
        )}
        {rows?.map((m, i) => {
          const mine = m.sender?.id === me.userId;
          const again = goesOn(rows[i - 1], m);
          return (
            <div key={m.id} className={`flex gap-3 ${mine ? "justify-end" : ""} ${again ? "mt-1" : i ? "mt-5" : ""}`}>
              {!mine && (again ? <span className="w-8 shrink-0" /> : <PersonAvatar person={m.sender} size={32} onClick={() => openProfile(m.sender?.id)} />)}
              <div className="min-w-0 max-w-[600px]">
                {!again && (
                  <p className={`mb-1 flex flex-wrap items-center gap-x-2 text-[13px] leading-5 text-stone-500 ${mine ? "justify-end" : ""}`}>
                    {mine ? <span className="font-medium text-ink">You</span> : <PersonName person={m.sender} onOpen={() => openProfile(m.sender?.id)} />}
                    <span>{ago(m.createdAt)}</span>
                  </p>
                )}
                <div className={`flex items-start gap-1 ${mine ? "flex-row-reverse" : ""}`}>
                  <div className={`min-w-0 rounded-2xl px-4 py-2 ${mine ? "bg-ink text-white" : "bg-stone-100 text-ink"}`}>
                    {m.replyTo && (
                      <p className={`mb-1 truncate border-l-2 pl-2 text-[13px] leading-5 ${mine ? "border-white/40 text-white/80" : "border-stone-400 text-stone-600"}`}>
                        {m.replyTo.senderName}: {m.replyTo.body}
                      </p>
                    )}
                    <p className="whitespace-pre-line text-[14px] leading-6 [overflow-wrap:anywhere]">{m.body}</p>
                  </div>
                  <ActionMenu
                    label="Message actions"
                    className="shrink-0"
                    items={[
                      canWrite && { label: "Reply", onSelect: () => setReplyTo(m) },
                      mine && { label: "Delete", danger: true, onSelect: () => setDialog({ ask: "delete", message: m }) },
                      isTeam && !mine && { label: "Remove (moderator)", danger: true, onSelect: () => setDialog({ ask: "remove", message: m }) },
                      !mine && { label: "Report", onSelect: () => setDialog({ ask: "report", message: m }) },
                    ]}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-[var(--line)] p-3">
        {canWrite ? (
          <WriteBar
            name="Message"
            label="Send a message"
            placeholder="Write a message"
            max={me.limits?.chatChars || 1000}
            text={text}
            onText={setText}
            onSubmit={send}
            busy={busy}
            replyTo={replyTo && (replyTo.sender?.fullName || "a former member")}
            onCancelReply={() => setReplyTo(null)}
            mentions={mentions}
            onMentions={setMentions}
            problem={problem}
            enterSends
          />
        ) : (
          <p className="px-1 py-1 text-[14px] leading-6 text-stone-500">You can read the chat but not write in it.</p>
        )}
      </div>

      {dialog && <ContentDialog ask={dialog.ask} type="message" id={dialog.message.id} author={dialog.message.sender?.fullName} onGone={() => setRows((current) => withoutId(current || [], dialog.message.id))} onClose={() => setDialog(null)} />}
    </section>
  );
}
