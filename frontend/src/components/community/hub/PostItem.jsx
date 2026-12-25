// One post of the feed: author, content by kind, reactions, comments, and what this person may do with it.
import { useState } from "react";
import { MessageCircle, Pin, Send } from "lucide-react";
import { ActionDialog, Drawer } from "@/components/admin/primitives";
import { Badge, Card } from "@/components/app/primitives";
import { InlineError } from "@/components/community/communityParts";
import { candidateCommunitiesApi } from "@/api/candidateCommunitiesApi";
import { communityHubApi } from "@/api/communityHubApi";
import { LIMITS } from "@/lib/communityMap";
import { POST_KINDS, ago, hubErrorText, isOfficialKind, postKindLabel, safeLink } from "@/lib/communityHub";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";
import CommentThread from "./CommentThread";
import { useHub } from "./HubContext";
import { MoreMenu, PersonAvatar, PersonName, ReactionBar, ReasonDrawer } from "./parts";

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
    <Drawer title="Show interest" subtitle={post.title} onClose={onClose}>
      <div className="space-y-4">
        <label className="block text-[12.5px] font-semibold text-stone-600">
          Message (optional)
          <textarea value={message} rows={4} maxLength={LIMITS.message} onChange={(e) => setMessage(e.target.value)} className="field mt-1.5 !h-auto py-2.5" placeholder="Anything you want them to know." />
        </label>
        {error && <InlineError message={error} />}
        <div className="flex gap-2">
          <button type="button" onClick={send} disabled={busy} className="btn-primary disabled:opacity-50"><Send size={15} /> Send</button>
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
        </div>
      </div>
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
  const kind = POST_KINDS[post.kind];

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
      const changes = { body: draft.body, ...(post.kind !== "text" && post.kind !== "image" ? { title: draft.title } : {}), ...(post.kind === "resource" ? { link_url: draft.linkUrl } : {}) };
      onChange({ ...post, ...(await communityHubApi.editPost(communityId, post.id, changes)) });
      setEditing(false);
      setEditError("");
    } catch (problem) {
      setEditError(problem.field?.("title") || problem.field?.("body") || problem.field?.("link_url") || hubErrorText(problem));
    }
  };

  const mine = post.permissions.canEdit;
  const menu = [
    mine && { label: "Edit", onClick: () => { setDraft({ title: post.title, body: post.body, linkUrl: post.linkUrl }); setEditing(true); } },
    isTeam && { label: post.isPinned ? "Unpin" : "Pin to the top", onClick: togglePin },
    isTeam && { label: post.commentsLocked ? "Reopen comments" : "Close comments", onClick: toggleLock },
    post.permissions.canDelete && { label: "Delete", danger: true, onClick: () => setDialog("delete") },
    post.permissions.canRemove && { label: "Remove (moderator)", danger: true, onClick: () => setDialog("remove") },
    !post.permissions.canDelete && { label: "Report", onClick: () => setDialog("report") },
  ];

  return (
    <Card className={`p-4 ${post.isPinned ? "border-brand/30" : ""}`} id={`post-${post.id}`}>
      <article aria-label={post.title || `${postKindLabel(post.kind)} by ${post.author?.fullName || "a member"}`}>
        <header className="flex items-start gap-3">
          <PersonAvatar person={post.author} onClick={() => openProfile(post.author?.id)} />
          <div className="min-w-0 flex-1">
            <PersonName person={post.author} onOpen={() => openProfile(post.author?.id)} />
            <p className="text-[11.5px] text-stone-400">{ago(post.createdAt)}{post.editedAt ? " · edited" : ""}</p>
          </div>
          <MoreMenu label="Post actions" items={menu} />
        </header>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Badge tone={kind?.tone || "neutral"}>{postKindLabel(post.kind)}</Badge>
          {post.isPinned && <Badge tone="brand"><Pin size={11} className="mr-1 inline" />Pinned</Badge>}
          {post.closed && <Badge tone="neutral">Closed</Badge>}
          {post.commentsLocked && <Badge tone="neutral">Comments closed</Badge>}
        </div>

        {editing ? (
          <div className="mt-2 space-y-2">
            {post.kind !== "text" && post.kind !== "image" && (
              <input value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} maxLength={200} aria-label="Edit title" className="field" />
            )}
            <textarea value={draft.body} onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))} rows={4} maxLength={5000} aria-label="Edit text" className="field !h-auto py-2.5" />
            {post.kind === "resource" && <input value={draft.linkUrl} onChange={(e) => setDraft((d) => ({ ...d, linkUrl: e.target.value }))} aria-label="Edit link" className="field" />}
            {editError && <InlineError message={editError} />}
            <div className="flex gap-2">
              <button type="button" onClick={save} className="btn-primary !h-9 text-[12.5px]">Save</button>
              <button type="button" onClick={() => setEditing(false)} className="btn-secondary !h-9 text-[12.5px]">Cancel</button>
            </div>
          </div>
        ) : (
          <>
            {post.title && <h3 className="mt-2 text-[15px] font-semibold text-ink">{post.title}</h3>}
            {post.body && <p className="mt-1.5 whitespace-pre-line text-[13.5px] leading-relaxed text-stone-700">{post.body}</p>}
            {link && (
              <a href={link} target="_blank" rel="noreferrer noopener" className="mt-2 inline-block break-all text-[13px] font-semibold text-brand hover:underline">{link}</a>
            )}
            {post.imageUrl && <img src={post.imageUrl} alt={post.title || "Shared by a member"} className="mt-3 max-h-96 rounded-xl border border-[var(--line)] object-contain" />}
            {post.mentions?.length > 0 && (
              <p className="mt-2 text-[12px] text-stone-500">Mentioned: {post.mentions.map((m) => `@${m.name}`).join(", ")}</p>
            )}
            {official && (apply || post.closesAt) && (
              <p className="mt-2 text-[12px] text-stone-500">
                {post.closesAt ? `Closes ${formatDate(post.closesAt)}` : ""}{post.closesAt && apply ? " · " : ""}
                {apply && <a href={apply} target="_blank" rel="noreferrer noopener" className="font-semibold text-brand hover:underline">How to apply</a>}
              </p>
            )}
          </>
        )}

        <footer className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--line)] pt-3">
          <ReactionBar summary={post.reactions} onChange={react} disabled={!canWrite} />
          <button type="button" aria-expanded={showComments} onClick={() => setShowComments((v) => !v)} className="flex items-center gap-1.5 text-[12.5px] font-semibold text-stone-600 hover:text-ink">
            <MessageCircle size={14} /> {post.commentCount} {post.commentCount === 1 ? "comment" : "comments"}
          </button>
          {official && !isTeam && !post.closed && (
            post.responded ? (
              <Badge tone="success">You showed interest</Badge>
            ) : (
              <button type="button" onClick={() => setDialog("interest")} className="btn-secondary !h-8 !px-3 text-[12px]">I am interested</button>
            )
          )}
          {official && isTeam && post.interestedCount != null && <span className="text-[12px] text-stone-500">{post.interestedCount} interested</span>}
        </footer>

        {showComments && <CommentThread post={post} onCountChange={(delta) => onChange({ ...post, commentCount: Math.max(0, post.commentCount + delta) })} />}
      </article>

      {dialog === "delete" && (
        <ActionDialog
          title="Delete your post?"
          message="It will disappear for everyone, along with the conversation under it."
          confirmLabel="Delete"
          tone="danger"
          onClose={() => setDialog("")}
          onConfirm={async () => {
            try {
              await communityHubApi.deletePost(communityId, post.id);
              onGone(post.id);
            } catch (problem) {
              fail(problem);
              setDialog("");
            }
          }}
        />
      )}
      {dialog === "remove" && (
        <ReasonDrawer
          title="Remove this post"
          subtitle={post.author?.fullName}
          intro="The author is told why. The post is hidden for everyone and any reports about it are settled."
          placeholder="Why is it being removed?"
          confirmLabel="Remove post"
          onClose={() => setDialog("")}
          onSubmit={async ({ reason }) => {
            await communityHubApi.removePost(communityId, post.id, reason);
            toast({ title: "Post removed" });
            onGone(post.id);
          }}
        />
      )}
      {dialog === "report" && (
        <ReasonDrawer
          title="Report this post"
          subtitle={post.author?.fullName}
          intro="The community team and the platform admins will look at it. The author is not told who reported it."
          label="What is wrong?"
          confirmLabel="Send report"
          onClose={() => setDialog("")}
          onSubmit={async ({ reason }) => {
            await communityHubApi.report(communityId, { targetType: "post", targetId: post.id, reason });
            toast({ title: "Reported", message: "Thank you. The team will take a look." });
            setDialog("");
          }}
        />
      )}
      {dialog === "interest" && (
        <InterestDrawer post={post} onClose={() => setDialog("")} onDone={() => { setDialog(""); onChange({ ...post, responded: true }); }} />
      )}
    </Card>
  );
}
