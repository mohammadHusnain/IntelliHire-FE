// The comments of one post: threaded replies (one level), reactions, editing, deleting, reporting and moderation.
import { useEffect, useState } from "react";
import { Loader2, Reply, Send } from "lucide-react";
import { ActionDialog } from "@/components/admin/primitives";
import { InlineError, Loading } from "@/components/community/communityParts";
import { communityHubApi } from "@/api/communityHubApi";
import { ago, hubErrorText } from "@/lib/communityHub";
import { toast } from "@/store/toastStore";
import { useHub, useHubEvents } from "./HubContext";
import { MentionPicker } from "./Composer";
import { MoreMenu, PersonAvatar, PersonName, ReactionBar, ReasonDrawer } from "./parts";

/** Apply `change` to the comment with this id wherever it is (top level or reply). */
const mapComment = (rows, id, change) =>
  rows.map((c) => (c.id === id ? change(c) : { ...c, replies: c.replies.map((r) => (r.id === id ? change(r) : r)) }));

/** One comment (or reply). Module level so its editing state survives the thread re-rendering. */
function CommentRow({ comment, reply = false, locked, onReply, onReact, onEdited, onDialog }) {
  const { communityId, me, canWrite, openProfile } = useHub();
  const removed = comment.status === "removed";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);
  const [editError, setEditError] = useState("");
  const mine = comment.permissions.canEdit;
  const save = async () => {
    try {
      const updated = await communityHubApi.editComment(communityId, comment.id, draft.trim());
      onEdited(comment.id, updated);
      setEditing(false);
    } catch (e) {
      setEditError(hubErrorText(e));
    }
  };
  if (removed) {
    return <p className="rounded-xl bg-stone-50 px-3 py-2 text-[12.5px] italic text-stone-500">{comment.removedNotice || "Removed."}</p>;
  }
  return (
    <div className="flex gap-2.5">
      <PersonAvatar person={comment.author} size={reply ? 26 : 32} onClick={() => openProfile(comment.author?.id)} />
      <div className="min-w-0 flex-1">
        <div className="rounded-2xl bg-stone-50 px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <PersonName person={comment.author} onOpen={() => openProfile(comment.author?.id)} />
            <MoreMenu
              label="Comment actions"
              items={[
                mine && { label: "Edit", onClick: () => { setDraft(comment.body); setEditing(true); } },
                comment.permissions.canDelete && { label: "Delete", danger: true, onClick: () => onDialog({ kind: "delete", comment }) },
                comment.permissions.canRemove && { label: "Remove (moderator)", danger: true, onClick: () => onDialog({ kind: "remove", comment }) },
                !mine && { label: "Report", onClick: () => onDialog({ kind: "report", comment }) },
              ]}
            />
          </div>
          {comment.replyTo && reply && <p className="text-[11.5px] text-stone-400">Replying to {comment.replyTo.fullName}</p>}
          {editing ? (
            <div className="mt-1 space-y-2">
              <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} maxLength={me.limits?.commentChars || 2000} aria-label="Edit comment" className="field !h-auto py-2" />
              {editError && <InlineError message={editError} />}
              <div className="flex gap-2">
                <button type="button" onClick={save} className="btn-primary !h-8 text-[12px]">Save</button>
                <button type="button" onClick={() => setEditing(false)} className="btn-secondary !h-8 text-[12px]">Cancel</button>
              </div>
            </div>
          ) : (
            <p className="whitespace-pre-line text-[13px] leading-relaxed text-stone-700">{comment.body}</p>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-3 pl-1 text-[11.5px] text-stone-400">
          <span>{ago(comment.createdAt)}{comment.editedAt ? " · edited" : ""}</span>
          {canWrite && !locked && (
            <button type="button" onClick={() => onReply(comment)} className="flex items-center gap-1 font-semibold text-stone-500 hover:text-ink"><Reply size={12} /> Reply</button>
          )}
          <ReactionBar summary={comment.reactions} onChange={onReact(comment)} disabled={!canWrite} />
        </div>
      </div>
    </div>
  );
}

export default function CommentThread({ post, onCountChange }) {
  const { communityId, me, isTeam, canWrite, writeNotice } = useHub();
  const [rows, setRows] = useState(null);
  const [next, setNext] = useState(0);
  const [error, setError] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [text, setText] = useState("");
  const [mentions, setMentions] = useState([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [dialog, setDialog] = useState(null);
  const locked = post.commentsLocked && !isTeam;

  const [version, setVersion] = useState(0);
  const load = () => setVersion((v) => v + 1);

  useEffect(() => {
    let live = true;
    communityHubApi
      .comments(communityId, post.id, { page: 1 })
      .then((page) => {
        if (!live) return;
        setRows(page.results);
        setNext(page.hasNext ? 2 : 0);
        setError("");
      })
      .catch((e) => live && setError(hubErrorText(e)));
    return () => {
      live = false;
    };
  }, [communityId, post.id, version]);

  useHubEvents(({ event, data }) => {
    if (event === "comment.created" && data.postId === post.id) load();
  });

  const more = async () => {
    try {
      const page = await communityHubApi.comments(communityId, post.id, { page: next });
      setRows((current) => [...current, ...page.results.filter((c) => !current.some((x) => x.id === c.id))]);
      setNext(page.hasNext ? next + 1 : 0);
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
      const created = await communityHubApi.addComment(communityId, post.id, { body: text.trim(), parentId: replyTo?.id || null, mentions: mentions.map((m) => m.id) });
      setRows((current) =>
        created.parentId ? current.map((c) => (c.id === created.parentId ? { ...c, replies: [...c.replies, created] } : c)) : [...current, { ...created, replies: [] }],
      );
      setText("");
      setReplyTo(null);
      setMentions([]);
      onCountChange(1);
    } catch (e2) {
      setProblem(hubErrorText(e2));
    } finally {
      setBusy(false);
    }
  };

  const react = (comment) => async (kind) => {
    const summary = kind ? await communityHubApi.react(communityId, "comment", comment.id, kind) : await communityHubApi.unreact(communityId, "comment", comment.id);
    setRows((current) => mapComment(current, comment.id, (c) => ({ ...c, reactions: summary })));
  };

  const dropped = (comment, how) => {
    setRows((current) => {
      const next2 = current
        .map((c) => ({ ...c, replies: c.replies.filter((r) => r.id !== comment.id) }))
        .filter((c) => c.id !== comment.id || c.replies.length > 0);
      return next2.map((c) =>
        c.id === comment.id ? { ...c, status: "removed", author: null, body: "", removedNotice: how === "mine" ? "Removed by its author." : "Removed by a moderator." } : c,
      );
    });
    onCountChange(-1);
  };

  const run = async (task, done) => {
    try {
      await task();
      done();
    } catch (e) {
      toast({ title: hubErrorText(e), type: "error" });
    }
  };

  const shared = {
    locked,
    onReply: setReplyTo,
    onReact: react,
    onDialog: setDialog,
    onEdited: (id, updated) => setRows((current) => mapComment(current, id, (c) => ({ ...c, body: updated.body, editedAt: updated.editedAt }))),
  };

  return (
    <div className="mt-3 space-y-3 border-t border-[var(--line)] pt-3">
      {rows === null && !error && <Loading label="Loading comments" />}
      {error && <InlineError message={error} onRetry={load} />}
      {rows?.length === 0 && <p className="text-[12.5px] text-stone-500">No comments yet. Be the first.</p>}
      {rows?.map((comment) => (
        <div key={comment.id} className="space-y-2">
          <CommentRow comment={comment} {...shared} />
          {comment.replies.length > 0 && (
            <div className="ml-9 space-y-2 border-l border-[var(--line)] pl-3">
              {comment.replies.map((reply) => <CommentRow key={reply.id} comment={reply} reply {...shared} />)}
            </div>
          )}
        </div>
      ))}
      {next > 0 && <button type="button" onClick={more} className="text-[12.5px] font-semibold text-brand hover:underline">Show more comments</button>}

      {locked ? (
        <p className="text-[12.5px] text-stone-500">Comments on this post are closed.</p>
      ) : !canWrite ? (
        <p className="text-[12.5px] text-stone-500">{writeNotice}</p>
      ) : (
        <form onSubmit={send} className="space-y-2" aria-label="Write a comment">
          {replyTo && (
            <p className="flex items-center gap-2 text-[12px] text-stone-500">
              Replying to <strong className="text-ink">{replyTo.author?.fullName}</strong>
              <button type="button" onClick={() => setReplyTo(null)} className="font-semibold text-brand hover:underline">Cancel</button>
            </p>
          )}
          <div className="flex gap-2">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={me.limits?.commentChars || 2000} aria-label="Comment" placeholder={replyTo ? "Write a reply…" : "Write a comment…"} className="field !h-auto min-h-[40px] flex-1 py-2" />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Send comment" className="btn-primary !h-10 shrink-0 disabled:opacity-50">
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            </button>
          </div>
          <MentionPicker value={mentions} onChange={setMentions} />
          {problem && <InlineError message={problem} />}
        </form>
      )}

      {dialog?.kind === "delete" && (
        <ActionDialog
          title="Delete your comment?"
          message="It will disappear for everyone."
          confirmLabel="Delete"
          tone="danger"
          onClose={() => setDialog(null)}
          onConfirm={() => run(() => communityHubApi.deleteComment(communityId, dialog.comment.id), () => { dropped(dialog.comment, "mine"); setDialog(null); })}
        />
      )}
      {dialog?.kind === "remove" && (
        <ReasonDrawer
          title="Remove this comment"
          subtitle={dialog.comment.author?.fullName}
          intro="The author is told why. The comment is hidden for everyone."
          placeholder="Why is it being removed?"
          confirmLabel="Remove comment"
          onClose={() => setDialog(null)}
          onSubmit={async ({ reason }) => {
            await communityHubApi.removeComment(communityId, dialog.comment.id, reason);
            dropped(dialog.comment, "moderator");
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === "report" && (
        <ReasonDrawer
          title="Report this comment"
          subtitle={dialog.comment.author?.fullName}
          intro="The community team and the platform admins will look at it. The author is not told who reported it."
          label="What is wrong?"
          confirmLabel="Send report"
          onClose={() => setDialog(null)}
          onSubmit={async ({ reason }) => {
            await communityHubApi.report(communityId, { targetType: "comment", targetId: dialog.comment.id, reason });
            toast({ title: "Reported", message: "Thank you. The team will take a look." });
            setDialog(null);
          }}
        />
      )}
    </div>
  );
}
