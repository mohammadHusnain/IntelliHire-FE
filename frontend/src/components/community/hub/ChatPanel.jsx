// The group chat of a community: one room, newest at the bottom, earlier messages on request, live delivery.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Loader2, Search, Send, X } from "lucide-react";
import { ActionDialog } from "@/components/admin/primitives";
import { EmptyState } from "@/components/app/primitives";
import { InlineError, Loading } from "@/components/community/communityParts";
import { communityHubApi } from "@/api/communityHubApi";
import { ago, hubErrorText, prependOlder, upsert, withoutId } from "@/lib/communityHub";
import { useDebounced } from "@/hooks/useDebounced";
import { toast } from "@/store/toastStore";
import { MessageSquare } from "lucide-react";
import { useHub, useHubEvents } from "./HubContext";
import { MentionPicker } from "./Composer";
import { MoreMenu, PersonAvatar, PersonName, ReasonDrawer } from "./parts";

export default function ChatPanel({ onRead }) {
  const { communityId, me, isTeam, canWrite, writeNotice, openProfile } = useHub();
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

  const gone = (id) => setRows((current) => withoutId(current || [], id));

  return (
    <section aria-label="Group chat" className="flex h-[min(70vh,640px)] flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
      <div className="flex items-center gap-2 border-b border-[var(--line)] px-3 py-2">
        {searching ? (
          <>
            <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search the chat" placeholder="Search messages or people" className="field !h-9 flex-1" />
            <button type="button" aria-label="Close search" onClick={() => { setSearch(""); setSearching(false); }} className="icon-btn flex h-8 w-8 items-center justify-center rounded-full text-stone-500 hover:bg-stone-100"><X size={16} /></button>
          </>
        ) : (
          <>
            <p className="flex-1 text-[13px] font-semibold text-ink">{me.community.name} chat</p>
            <button type="button" aria-label="Search the chat" onClick={() => setSearching(true)} className="icon-btn flex h-8 w-8 items-center justify-center rounded-full text-stone-500 hover:bg-stone-100"><Search size={16} /></button>
          </>
        )}
      </div>

      <div ref={box} onScroll={onScroll} className="flex-1 space-y-3 overflow-y-auto px-3 py-3" aria-live="polite">
        {rows === null && !error && <Loading label="Loading the chat" />}
        {error && <InlineError message={error} onRetry={load} />}
        {hasMore && <button type="button" onClick={older} className="mx-auto block text-[12.5px] font-semibold text-brand hover:underline">Load earlier messages</button>}
        {rows?.length === 0 && (
          <EmptyState icon={MessageSquare} title={q ? "No messages match" : "No messages yet"} message={q ? "Try a different word or name." : "Say hello. Everyone in the community can read this chat."} />
        )}
        {rows?.map((m) => {
          const mine = m.sender?.id === me.userId;
          return (
            <div key={m.id} className="flex gap-2.5">
              <PersonAvatar person={m.sender} size={30} onClick={() => openProfile(m.sender?.id)} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <PersonName person={m.sender} onOpen={() => openProfile(m.sender?.id)} />
                  <span className="text-[11px] text-stone-400">{ago(m.createdAt)}</span>
                  <span className="ml-auto">
                    <MoreMenu
                      label="Message actions"
                      items={[
                        canWrite && { label: "Reply", onClick: () => setReplyTo(m) },
                        mine && { label: "Delete", danger: true, onClick: () => setDialog({ kind: "delete", message: m }) },
                        isTeam && !mine && { label: "Remove (moderator)", danger: true, onClick: () => setDialog({ kind: "remove", message: m }) },
                        !mine && { label: "Report", onClick: () => setDialog({ kind: "report", message: m }) },
                      ]}
                    />
                  </span>
                </div>
                {m.replyTo && (
                  <p className="mb-0.5 truncate rounded-lg border-l-2 border-stone-300 bg-stone-50 px-2 py-1 text-[11.5px] text-stone-500">
                    {m.replyTo.senderName}: {m.replyTo.body}
                  </p>
                )}
                <p className="whitespace-pre-line break-words text-[13.5px] leading-relaxed text-stone-700">{m.body}</p>
              </div>
            </div>
          );
        })}
      </div>

      {canWrite ? (
        <form onSubmit={send} className="space-y-1.5 border-t border-[var(--line)] p-3" aria-label="Send a message">
          {replyTo && (
            <p className="flex items-center gap-2 text-[12px] text-stone-500">
              Replying to <strong className="text-ink">{replyTo.sender?.fullName}</strong>
              <button type="button" onClick={() => setReplyTo(null)} className="font-semibold text-brand hover:underline">Cancel</button>
            </p>
          )}
          <div className="flex gap-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }}
              rows={1}
              maxLength={me.limits?.chatChars || 1000}
              aria-label="Message"
              placeholder="Write a message"
              className="field !h-auto min-h-[40px] flex-1 py-2"
            />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Send message" className="btn-primary !h-10 shrink-0 disabled:opacity-50">
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            </button>
          </div>
          <MentionPicker value={mentions} onChange={setMentions} />
          {problem && <InlineError message={problem} />}
        </form>
      ) : (
        <p className="border-t border-[var(--line)] p-3 text-[12.5px] text-stone-500">{writeNotice}</p>
      )}

      {dialog?.kind === "delete" && (
        <ActionDialog
          title="Delete your message?"
          message="It will disappear for everyone."
          confirmLabel="Delete"
          tone="danger"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            try {
              await communityHubApi.deleteChat(communityId, dialog.message.id);
              gone(dialog.message.id);
            } catch (e) {
              toast({ title: hubErrorText(e), type: "error" });
            }
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === "remove" && (
        <ReasonDrawer
          title="Remove this message"
          subtitle={dialog.message.sender?.fullName}
          intro="The sender is told why. The message is hidden for everyone."
          placeholder="Why is it being removed?"
          confirmLabel="Remove message"
          onClose={() => setDialog(null)}
          onSubmit={async ({ reason }) => {
            await communityHubApi.removeChat(communityId, dialog.message.id, reason);
            gone(dialog.message.id);
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === "report" && (
        <ReasonDrawer
          title="Report this message"
          subtitle={dialog.message.sender?.fullName}
          intro="The community team and the platform admins will look at it. The sender is not told who reported it."
          label="What is wrong?"
          confirmLabel="Send report"
          onClose={() => setDialog(null)}
          onSubmit={async ({ reason }) => {
            await communityHubApi.report(communityId, { targetType: "message", targetId: dialog.message.id, reason });
            toast({ title: "Reported", message: "Thank you. The team will take a look." });
            setDialog(null);
          }}
        />
      )}
    </section>
  );
}
