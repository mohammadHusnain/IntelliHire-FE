// The feed of a community: write a post, search, filter by kind, sort, and read what everyone shares.
import { useCallback, useEffect, useState } from "react";
import { Newspaper } from "lucide-react";
import { SearchField } from "@/components/admin/primitives";
import { EmptyState } from "@/components/app/primitives";
import { InlineError, Loading } from "@/components/community/communityParts";
import { communityHubApi } from "@/api/communityHubApi";
import { FEED_VIEWS, SORTS, hubErrorText, upsert, withoutId } from "@/lib/communityHub";
import { useDebounced } from "@/hooks/useDebounced";
import Composer from "./Composer";
import { useHub, useHubEvents } from "./HubContext";
import PostItem from "./PostItem";

export default function FeedPanel({ focusPostId = "" }) {
  const { communityId, me } = useHub();
  const [view, setView] = useState("all");
  const [sort, setSort] = useState("recent");
  const [query, setQuery] = useState("");
  const q = useDebounced(query);
  const [rows, setRows] = useState(null);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [fresh, setFresh] = useState(0);
  const [error, setError] = useState("");
  const [focused, setFocused] = useState(null);

  const [version, setVersion] = useState(0);
  const load = () => setVersion((v) => v + 1);
  const params = useCallback(() => ({ ...FEED_VIEWS.find((v) => v.value === view).params, sort, q: q.trim() }), [view, sort, q]);

  useEffect(() => {
    let live = true;
    communityHubApi
      .posts(communityId, params())
      .then((data) => {
        if (!live) return;
        setRows(data.results);
        setHasNext(data.hasNext);
        setPage(1);
        setFresh(0);
        setError("");
      })
      .catch((e) => live && setError(hubErrorText(e)));
    return () => {
      live = false;
    };
  }, [communityId, params, version]);

  // a post someone linked to (a notification or a mention): show it first, with its conversation open
  useEffect(() => {
    if (!focusPostId) return undefined;
    let live = true;
    communityHubApi
      .post(communityId, focusPostId)
      .then((post) => live && setFocused(post))
      .catch(() => live && setFocused(null));
    return () => {
      live = false;
    };
  }, [communityId, focusPostId]);

  useHubEvents(({ event, data }) => {
    if (event === "post.created" && data.authorId !== me.userId) setFresh((n) => n + 1);
    else if (event === "post.removed") {
      setRows((current) => (current ? withoutId(current, data.postId) : current));
      setFocused((current) => (current?.id === data.postId ? null : current));
    } else if (event === "poll") load();
  });

  const more = async () => {
    try {
      const data = await communityHubApi.posts(communityId, { ...params(), page: page + 1 });
      setRows((current) => [...current, ...data.results.filter((p) => !current.some((x) => x.id === p.id))]);
      setHasNext(data.hasNext);
      setPage(page + 1);
    } catch (e) {
      setError(hubErrorText(e));
    }
  };

  const change = (post) => {
    setRows((current) => (current ? upsert(current, post) : current));
    setFocused((current) => (current?.id === post.id ? post : current));
  };
  const gone = (id) => {
    setRows((current) => (current ? withoutId(current, id) : current));
    setFocused((current) => (current?.id === id ? null : current));
  };
  const filtered = view !== "all" || q.trim() !== "";

  return (
    <div className="space-y-4">
      <Composer onPosted={() => { setView("all"); setQuery(""); load(); }} />

      <div className="space-y-3">
        <SearchField value={query} onChange={setQuery} placeholder="Search posts, questions and people" />
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show">
            {FEED_VIEWS.map((v) => (
              <button
                key={v.value}
                type="button"
                aria-pressed={view === v.value}
                onClick={() => setView(v.value)}
                className={`h-8 rounded-full border px-3 text-[12.5px] font-semibold ${view === v.value ? "border-ink bg-ink text-white" : "border-[var(--line)] text-stone-600 hover:bg-stone-50"}`}
              >
                {v.label}
              </button>
            ))}
          </div>
          <label className="ml-auto flex items-center gap-2 text-[12px] text-stone-500">
            Sort
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="field !h-8 !w-auto !py-0 text-[12.5px]" aria-label="Sort posts">
              {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
        </div>
      </div>

      {fresh > 0 && (
        <button type="button" onClick={load} className="w-full rounded-xl border border-brand/30 bg-brand-soft/50 py-2 text-[13px] font-semibold text-brand">
          {fresh} new {fresh === 1 ? "post" : "posts"} — show
        </button>
      )}
      {error && <InlineError message={error} onRetry={load} />}

      {focused && (
        <div aria-label="Linked post" className="space-y-1">
          <p className="text-[11.5px] font-semibold uppercase tracking-wide text-stone-400">Linked post</p>
          <PostItem key={`focus-${focused.id}`} post={focused} onChange={change} onGone={gone} autoOpenComments />
        </div>
      )}

      {rows === null && !error ? (
        <Loading label="Loading the feed" />
      ) : rows?.length === 0 ? (
        <EmptyState
          icon={Newspaper}
          title={filtered ? "Nothing matches" : "Nothing posted yet"}
          message={filtered ? "Try a different search or filter." : "Start a conversation, ask a question or share something useful."}
        />
      ) : (
        <div className="space-y-3">
          {rows?.filter((p) => p.id !== focused?.id).map((post) => <PostItem key={post.id} post={post} onChange={change} onGone={gone} />)}
        </div>
      )}
      {hasNext && <button type="button" onClick={more} className="btn-secondary mx-auto block">Show more posts</button>}
    </div>
  );
}
