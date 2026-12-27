// One post of the feed: author, content by kind, reactions, comments, and what this person may do with it.
import { useState } from "react";
import { Loader2, MessageCircle, Pin } from "lucide-react";
import { ActionMenu, Badge, Card, Drawer, FormField } from "@/components/app/primitives";
import { InlineError } from "@/components/community/communityParts";
import { candidateCommunitiesApi } from "@/api/candidateCommunitiesApi";
import { communityHubApi } from "@/api/communityHubApi";
import { LIMITS } from "@/lib/communityMap";
import { ago, hubErrorText, isOfficialKind, postKindLabel, safeLink } from "@/lib/communityHub";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";
import CommentThread from "./CommentThread";
import ContentDialog from "./ContentDialog";
import { useHub } from "./HubContext";
import { PersonAvatar, PersonName } from "./parts";
import ReactionBar from "./ReactionBar";

/** A member tells the company they are interested in an official post (the existing "respond" action). */
function InterestDrawer({ post, onClose, onDone }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const send = async () => {
    setBusy(true);
    setError("");
    try {
      await candidateCommunitiesApi.respond(post.id, message);
      toast({ title: "The company knows you are interested" });
      onDone();
    } catch (problem) {
      setError(problem.status === 409 ? "You have already told them you are interested." : problem.message);
      setBusy(false);
    }
  };

  return (
    <Drawer
      title="Show interest"
      subtitle={post.title}
      onClose={onClose}
      footer={(
        <div className="flex gap-2">
          <button type="button" onClick={send} disabled={busy} className="btn-primary">{busy && <Loader2 size={16} className="animate-spin" />} Send</button>
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
        </div>
      )}
    >
      <FormField label="Message (optional)" htmlFor="interest-message">
        <textarea id="interest-message" value={message} rows={4} maxLength={LIMITS.message} onChange={(e) => setMessage(e.target.value)} className="field !h-auto py-2.5" placeholder="Anything you want them to know" />
      </FormField>
      {error && <InlineError message={error} />}
    </Drawer>
  );
}

export default function PostItem({ post, onChange, onGone, autoOpenComments = false }) {
  const { communityId, isTeam, canWrite, openProfile } = useHub();
  const [showComments, setShowComments] = useState(autoOpenComments);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ title: post.title, body: post.body, linkUrl: post.linkUrl });
  const [editError, setEditError] = useState("");
  const [dialog, setDialog] = useState("");
  const official = isOfficialKind(post.kind);
  const link = safeLink(post.linkUrl);
  const apply = safeLink(post.applyUrl);
  const hasTitle = post.kind !== "text" && post.kind !== "image";

  const fail = (problem) => toast({ title: hubErrorText(problem), type: "error" });

  const react = async (value) => {
    const reactions = value ? await communityHubApi.react(communityId, "post", post.id, value) : await communityHubApi.unreact(communityId, "post", post.id);
    onChange({ ...post, reactions });
  };

  const togglePin = async () => {
    try {
      onChange({ ...post, ...(await communityHubApi.pin(communityId, post.id, !post.isPinned)) });
      toast({ title: post.isPinned ? "Unpinned" : "Pinned to the top" });
    } catch (problem) {
      fail(problem);
    }
  };
  const toggleLock = async () => {
    try {
      onChange({ ...post, ...(await communityHubApi.lockComments(communityId, post.id, !post.commentsLocked)) });
    } catch (problem) {
      fail(problem);
    }
  };
  const save = async () => {
    try {
      const changes = { body: draft.body, ...(hasTitle ? { title: draft.title } : {}), ...(post.kind === "resource" ? { link_url: draft.linkUrl } : {}) };
      onChange({ ...post, ...(await communityHubApi.editPost(communityId, post.id, changes)) });
      setEditing(false);
      setEditError("");
    } catch (problem) {
      setEditError(problem.field?.("title") || problem.field?.("body") || problem.field?.("link_url") || hubErrorText(problem));
    }
  };

  const menu = [
    post.permissions.canEdit && { label: "Edit", onSelect: () => { setDraft({ title: post.title, body: post.body, linkUrl: post.linkUrl }); setEditing(true); } },
    isTeam && { label: post.isPinned ? "Unpin" : "Pin to the top", onSelect: togglePin },
    isTeam && { label: post.commentsLocked ? "Reopen comments" : "Close comments", onSelect: toggleLock },
    post.permissions.canDelete && { label: "Delete", danger: true, onSelect: () => setDialog("delete") },
    post.permissions.canRemove && { label: "Remove (moderator)", danger: true, onSelect: () => setDialog("remove") },
    !post.permissions.canDelete && { label: "Report", onSelect: () => setDialog("report") },
  ];

  return (
    <Card className="p-4 sm:p-5" id={`post-${post.id}`}>
      <article aria-label={post.title || `${postKindLabel(post.kind)} by ${post.author?.fullName || "a member"}`}>
        <header className="flex items-start gap-3">
          <PersonAvatar person={post.author} size={40} onClick={() => openProfile(post.author?.id)} />
          <div className="min-w-0 flex-1">
            <PersonName person={post.author} onOpen={() => openProfile(post.author?.id)} />
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-5 text-stone-500">
              <span>{ago(post.createdAt)}{post.editedAt ? ", edited" : ""}</span>
              {post.kind !== "text" && <Badge tone={official ? "warning" : "neutral"}>{postKindLabel(post.kind)}</Badge>}
              {post.isPinned && <span className="inline-flex items-center gap-1 text-ink"><Pin size={14} aria-hidden /><span>Pinned</span></span>}
              {post.closed && <Badge>Closed</Badge>}
              {post.commentsLocked && <Badge>Comments closed</Badge>}
            </p>
          </div>
          <ActionMenu label="Post actions" items={menu} className="-mr-2 -mt-1 shrink-0" />
        </header>

        {editing ? (
          <div className="mt-4 space-y-3">
            {hasTitle && <input value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} maxLength={200} aria-label="Edit title" className="field" />}
            <textarea value={draft.body} onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))} rows={4} maxLength={5000} aria-label="Edit text" className="field !h-auto py-2.5" />
            {post.kind === "resource" && <input value={draft.linkUrl} onChange={(e) => setDraft((d) => ({ ...d, linkUrl: e.target.value }))} aria-label="Edit link" className="field" />}
            {editError && <InlineError message={editError} />}
            <div className="flex gap-2">
              <button type="button" onClick={save} className="btn-dark">Save</button>
              <button type="button" onClick={() => setEditing(false)} className="btn-secondary">Cancel</button>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-2 [overflow-wrap:anywhere]">
            {post.title && <h3 className="text-[16px] font-semibold leading-6 text-ink">{post.title}</h3>}
            {post.body && <p className="whitespace-pre-line text-[14px] leading-6 text-stone-600">{post.body}</p>}
            {link && <a href={link} target="_blank" rel="noreferrer noopener" className="inline-block break-all text-[14px] font-medium text-brand hover:underline">{link}</a>}
            {post.imageUrl && <img src={post.imageUrl} alt={post.title || "Shared by a member"} loading="lazy" className="max-h-96 rounded-xl border border-[var(--line)] object-contain" />}
            {post.mentions?.length > 0 && <p className="text-[13px] leading-5 text-stone-500">Mentioned: {post.mentions.map((m) => `@${m.name}`).join(", ")}</p>}
            {official && (apply || post.closesAt) && (
              <p className="flex flex-wrap gap-x-4 text-[14px] leading-6 text-stone-600">
                {post.closesAt && <span>Closes {formatDate(post.closesAt)}</span>}
                {apply && <a href={apply} target="_blank" rel="noreferrer noopener" className="font-medium text-brand hover:underline">How to apply</a>}
              </p>
            )}
          </div>
        )}

        <footer className="-ml-2 mt-3 flex flex-wrap items-center gap-x-2 gap-y-1">
          <ReactionBar type="post" id={post.id} summary={post.reactions} onChange={react} disabled={!canWrite} />
          <button type="button" aria-expanded={showComments} onClick={() => setShowComments((v) => !v)} className="btn-ghost !px-2">
            <MessageCircle size={16} aria-hidden /> {post.commentCount} {post.commentCount === 1 ? "comment" : "comments"}
          </button>
          {official && !isTeam && !post.closed && (
            <span className="ml-auto pl-2">{post.responded ? <Badge tone="success">You showed interest</Badge> : <button type="button" onClick={() => setDialog("interest")} className="btn-secondary">I am interested</button>}</span>
          )}
          {official && isTeam && post.interestedCount != null && <span className="ml-auto pl-2 text-[13px] text-stone-500">{post.interestedCount} interested</span>}
        </footer>

        {showComments && <CommentThread post={post} onCountChange={(delta) => onChange({ ...post, commentCount: Math.max(0, post.commentCount + delta) })} />}
      </article>

      {dialog === "interest" && <InterestDrawer post={post} onClose={() => setDialog("")} onDone={() => { setDialog(""); onChange({ ...post, responded: true }); }} />}
      {dialog && dialog !== "interest" && <ContentDialog ask={dialog} type="post" id={post.id} author={post.author?.fullName} onGone={() => onGone(post.id)} onClose={() => setDialog("")} />}
    </Card>
  );
}
