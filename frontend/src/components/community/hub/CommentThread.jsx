// The comments of one post: threaded replies (one level), reactions, editing, deleting, reporting and moderation.
import { useEffect, useState } from "react";
import { ActionMenu } from "@/components/app/primitives";
import { InlineError, Loading } from "@/components/community/communityParts";
import { communityHubApi } from "@/api/communityHubApi";
import { ago, hubErrorText } from "@/lib/communityHub";
import { useHub, useHubEvents } from "./HubContext";
import ContentDialog from "./ContentDialog";
import { PersonAvatar, PersonName } from "./parts";
import ReactionBar from "./ReactionBar";
import WriteBar from "./WriteBar";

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
  if (removed) return <p className="rounded-2xl bg-stone-50 px-4 py-3 text-[13px] leading-5 text-stone-500">{comment.removedNotice || "Removed."}</p>;
  return (
    <div className="flex gap-3">
      <PersonAvatar person={comment.author} size={reply ? 28 : 32} onClick={() => openProfile(comment.author?.id)} />
      <div className="min-w-0 flex-1">
        <div className="rounded-2xl bg-stone-50 py-2 pl-4 pr-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 pt-2 text-[13px] leading-5 text-stone-500">
              <PersonName person={comment.author} onOpen={() => openProfile(comment.author?.id)} />
              <span>{ago(comment.createdAt)}{comment.editedAt ? ", edited" : ""}</span>
            </div>
            <ActionMenu
              label="Comment actions"
              className="shrink-0"
              items={[
                mine && { label: "Edit", onSelect: () => { setDraft(comment.body); setEditing(true); } },
                comment.permissions.canDelete && { label: "Delete", danger: true, onSelect: () => onDialog({ ask: "delete", comment }) },
                comment.permissions.canRemove && { label: "Remove (moderator)", danger: true, onSelect: () => onDialog({ ask: "remove", comment }) },
                !mine && { label: "Report", onSelect: () => onDialog({ ask: "report", comment }) },
              ]}
            />
          </div>
          <div className="pb-1 pr-3">
            {comment.replyTo && reply && <p className="text-[13px] leading-5 text-stone-500">Replying to {comment.replyTo.fullName}</p>}
            {editing ? (
              <div className="mt-1 space-y-2">
                <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} maxLength={me.limits?.commentChars || 2000} aria-label="Edit comment" className="field !h-auto py-2" />
                {editError && <InlineError message={editError} />}
                <div className="flex gap-2">
                  <button type="button" onClick={save} className="btn-dark">Save</button>
                  <button type="button" onClick={() => setEditing(false)} className="btn-secondary">Cancel</button>
                </div>
              </div>
            ) : (
              <p className="whitespace-pre-line text-[14px] leading-6 text-stone-600 [overflow-wrap:anywhere]">{comment.body}</p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1 pl-2">
          {canWrite && !locked && <button type="button" onClick={() => onReply(comment)} className="btn-ghost !px-2">Reply</button>}
          <ReactionBar type="comment" id={comment.id} summary={comment.reactions} onChange={onReact(comment)} disabled={!canWrite} />
        </div>
      </div>
    </div>
  );
}

export default function CommentThread({ post, onCountChange }) {
  const { communityId, me, isTeam, canWrite } = useHub();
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

  const shared = {
    locked,
    onReply: setReplyTo,
    onReact: react,
    onDialog: setDialog,
    onEdited: (id, updated) => setRows((current) => mapComment(current, id, (c) => ({ ...c, body: updated.body, editedAt: updated.editedAt }))),
  };

  return (
    <div className="mt-3 space-y-4 border-t border-[var(--line)] pt-4">
      {rows === null && !error && <Loading label="Loading comments" />}
      {error && <InlineError message={error} onRetry={load} />}
      {rows?.length === 0 && <p className="text-[14px] text-stone-500">No comments yet.</p>}
      {rows?.map((comment) => (
        <div key={comment.id} className="space-y-2">
          <CommentRow comment={comment} {...shared} />
          {comment.replies.length > 0 && (
            <div className="space-y-2 pl-6 sm:pl-11">
              {comment.replies.map((reply) => <CommentRow key={reply.id} comment={reply} reply {...shared} />)}
            </div>
          )}
        </div>
      ))}
      {next > 0 && <button type="button" onClick={more} className="quiet-link">Show more comments</button>}

      {locked ? (
        <p className="text-[14px] text-stone-500">Comments on this post are closed.</p>
      ) : !canWrite ? (
        <p className="text-[14px] text-stone-500">You can read the comments but not write one.</p>
      ) : (
        <WriteBar
          name="Comment"
          label="Write a comment"
          placeholder={replyTo ? "Write a reply" : "Write a comment"}
          max={me.limits?.commentChars || 2000}
          text={text}
          onText={setText}
          onSubmit={send}
          busy={busy}
          replyTo={replyTo && (replyTo.author?.fullName || "a former member")}
          onCancelReply={() => setReplyTo(null)}
          mentions={mentions}
          onMentions={setMentions}
          problem={problem}
        />
      )}

      {dialog && <ContentDialog ask={dialog.ask} type="comment" id={dialog.comment.id} author={dialog.comment.author?.fullName} onGone={(ask) => dropped(dialog.comment, ask === "delete" ? "mine" : "moderator")} onClose={() => setDialog(null)} />}
    </div>
  );
}
