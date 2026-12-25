// Community 2.0 (the hub): backend data <-> the shapes the feed, chat, members and messages screens use.
// One place for the enums, the friendly wording of the server's error codes, and the small list helpers
// that keep live updates and paging from duplicating or losing rows.

import { relativeTime } from "@/lib/candidateStats";

/** snake_case keys -> camelCase, deep. Values (ids, dates, text) are left exactly as they are. */
export function camel(value) {
  if (Array.isArray(value)) return value.map(camel);
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, v]) => [key.replace(/_([a-z])/g, (_, c) => c.toUpperCase()), camel(v)]));
  }
  return value;
}

export function toQuery(params) {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null && value !== "" && value !== false) q.set(key, value);
  const text = q.toString();
  return text ? `?${text}` : "";
}

export const pageOf = (data) => ({ count: data.count, hasNext: Boolean(data.next), results: camel(data.results) });

/** "5 min ago" for an ISO timestamp from the server. */
export const ago = (iso) => (iso ? relativeTime(new Date(iso).getTime()) : "");

// --- Reactions -----------------------------------------------------------------------------------
export const REACTIONS = [
  { value: "like", label: "Like", emoji: "👍" },
  { value: "love", label: "Love", emoji: "❤️" },
  { value: "celebrate", label: "Celebrate", emoji: "🎉" },
  { value: "insightful", label: "Insightful", emoji: "💡" },
  { value: "curious", label: "Curious", emoji: "🤔" },
];
export const reactionOf = (value) => REACTIONS.find((r) => r.value === value) || null;

// --- Posts ---------------------------------------------------------------------------------------
/** Every kind the hub knows. `official` ones are posted by the community team only. */
export const POST_KINDS = {
  text: { label: "Discussion", hint: "Share a thought or start a conversation.", tone: "neutral" },
  question: { label: "Question", hint: "Ask the community. A title is needed.", tone: "brand" },
  resource: { label: "Resource", hint: "Share a useful link. A title and the link are needed.", tone: "success" },
  image: { label: "Image", hint: "Share a picture (JPG or PNG, up to 2 MB).", tone: "neutral" },
  announcement: { label: "Announcement", hint: "Official news for every member.", tone: "warning", official: true },
  event: { label: "Event", hint: "An official event for members.", tone: "warning", official: true },
  internship: { label: "Internship", hint: "An official internship opening.", tone: "warning", official: true },
  job: { label: "Role", hint: "An official job opening.", tone: "warning", official: true },
};
export const postKindLabel = (kind) => POST_KINDS[kind]?.label ?? kind ?? "";
export const isOfficialKind = (kind) => Boolean(POST_KINDS[kind]?.official);

export const FEED_VIEWS = [
  { value: "all", label: "Everything", params: {} },
  { value: "official", label: "Official", params: { official: "true" } },
  { value: "questions", label: "Questions", params: { kind: "question" } },
  { value: "unanswered", label: "Unanswered", params: { kind: "question", unanswered: "true" } },
  { value: "resources", label: "Resources", params: { kind: "resource" } },
  { value: "mine", label: "My posts", params: { author: "me" } },
];
export const SORTS = [
  { value: "recent", label: "Newest" },
  { value: "popular", label: "Most talked about" },
];

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png"];
export const imageError = (file) => {
  if (!file) return "";
  if (!IMAGE_TYPES.includes(file.type)) return "Choose a JPG or PNG image.";
  if (file.size > MAX_IMAGE_BYTES) return "The image is larger than 2 MB.";
  return "";
};

/** A safe http(s) link or "". Anything else (javascript:, data:) is never rendered as a link. */
export function safeLink(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "";
  } catch {
    return "";
  }
}

// --- Errors --------------------------------------------------------------------------------------
const ERROR_TEXT = {
  official_only: "Only the community team can post jobs, internships, events and announcements.",
  comments_locked: "Comments on this post are closed.",
  pin_limit: "That is the most posts that can be pinned. Unpin one first.",
  community_archived: "This community is archived, so it is read-only.",
  blocked: "You cannot message this person.",
  no_shared_community: "You can only message people who share a community with you.",
  own_content: "You cannot report your own content. Delete it instead.",
  not_author: "You can only change your own content.",
};

/** The server's own sentence for a restriction (it names the end date and reason); a friendly one for the other codes. */
export function hubErrorText(problem) {
  if (!problem) return "";
  if (problem.status === 429) return "You are doing that too quickly. Please wait a moment.";
  return ERROR_TEXT[problem.code] || problem.message || "Something went wrong.";
}

// --- Restrictions --------------------------------------------------------------------------------
export const RESTRICT_DAYS = [
  { value: "1", label: "1 day" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "", label: "Until I lift it" },
];

// --- List helpers --------------------------------------------------------------------------------
/** Put `row` in `rows` by id: replaced where it is, else added at the end (or the start). */
export function upsert(rows, row, { atStart = false } = {}) {
  const index = rows.findIndex((r) => r.id === row.id);
  if (index >= 0) return rows.map((r, i) => (i === index ? row : r));
  return atStart ? [row, ...rows] : [...rows, row];
}

/** Older rows first, no duplicates: `older` (a page loaded with `before`) goes in front of `rows`. */
export function prependOlder(rows, older) {
  const have = new Set(rows.map((r) => r.id));
  return [...older.filter((r) => !have.has(r.id)), ...rows];
}

export const withoutId = (rows, id) => rows.filter((r) => r.id !== id);

/** Where a notification, mention or report should take someone inside the hub: `?tab=chat&post=<id>`. */
export function hubLink(communityId, { team = false, tab, post } = {}) {
  const base = team ? `/company/community/${communityId}/hub` : `/candidate/communities/${communityId}`;
  const q = toQuery({ tab, post });
  return base + q;
}

export const HUB_TABS = ["feed", "chat", "members", "reports"];
export const tabFrom = (value, team) => (HUB_TABS.includes(value) && (value !== "reports" || team) ? value : "feed");
