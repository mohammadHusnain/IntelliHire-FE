import { useState } from "react";
import { Plus } from "lucide-react";
import { ActionMenu, Badge, Card, EmptyState } from "@/components/app/primitives";
import { InlineError, Loading } from "@/components/community/communityParts";
import { communitiesApi } from "@/api/communitiesApi";
import { useRemote } from "@/hooks/useRemote";
import { postKindLabel, safeUrl } from "@/lib/communityMap";
import { formatDate, relativeTime } from "@/lib/candidateStats";
import { words } from "@/lib/interviewSessions";
import { toast } from "@/store/toastStore";
import PostForm from "./PostForm";
import ResponsesDrawer from "./ResponsesDrawer";

export default function PostsTab({ community, manage }) {
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState(null); // null | "new" | the post being edited
  const [responsesOf, setResponsesOf] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const posts = useRemote((o) => communitiesApi.posts(community.id, { pageSize: 50 }, o), [community.id, version]);
  const rows = posts.data?.results || [];
  const write = manage && <button type="button" onClick={() => setEditing("new")} className="btn-secondary"><Plus size={16} /> New post</button>;

  const remove = async (post) => {
    setBusy(post.id);
    setError("");
    try {
      await communitiesApi.deletePost(community.id, post.id);
      toast({ title: "Post removed" });
      setVersion((v) => v + 1);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-4">
      {error && <InlineError message={error} />}
      {posts.status === "error" && <InlineError message={posts.error.message} onRetry={posts.reload} />}
      {!posts.data ? posts.status === "loading" && <Loading label="Loading posts" /> : rows.length === 0 ? (
        <EmptyState title="Nothing posted yet" message={manage ? "Share an internship, a role, an event or an announcement with these members only." : "Nothing has been shared with this community yet."} action={write || undefined} />
      ) : (
        <>
          {write && <div className="flex justify-end">{write}</div>}
          <ul className="space-y-4">
            {rows.map((post) => {
              const link = safeUrl(post.applyUrl);
              return (
                <Card as="li" key={post.id} className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      {post.title && <h3 className="text-[16px] font-semibold leading-6 text-ink [overflow-wrap:anywhere]">{post.title}</h3>}
                      <p className="text-[13px] leading-5 text-stone-500">{words(postKindLabel(post.kind))}, posted {relativeTime(post.createdAt)}{post.closesAt && `, closes ${formatDate(post.closesAt)}`}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {post.closed && <Badge tone="neutral">Closed</Badge>}
                      {post.status === "archived" && <Badge tone="neutral">Archived</Badge>}
                      {manage && <ActionMenu label={`More for ${post.title || "this post"}`} items={[post.status !== "archived" && { label: "Edit", onSelect: () => setEditing(post) }, { label: "Remove post", danger: true, disabled: busy === post.id, onSelect: () => remove(post) }]} />}
                    </div>
                  </div>
                  <p className="mt-3 max-w-[70ch] whitespace-pre-line text-[14px] leading-6 text-stone-700 [overflow-wrap:anywhere]">{post.body}</p>
                  {(link || manage) && (
                    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                      {manage && <button type="button" onClick={() => setResponsesOf(post)} className="quiet-link">{post.responses ?? 0} interested</button>}
                      {link && <a href={link} target="_blank" rel="noreferrer noopener" className="text-[14px] font-medium text-brand hover:underline">How to apply</a>}
                    </div>
                  )}
                </Card>
              );
            })}
          </ul>
        </>
      )}
      {editing && <PostForm community={community} post={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setVersion((v) => v + 1); }} />}
      {responsesOf && <ResponsesDrawer community={community} post={responsesOf} onClose={() => setResponsesOf(null)} />}
    </div>
  );
}
