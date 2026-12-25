// Community 2.0, the hub (Module 12): feed, comments, reactions, group chat, members, reports and
// direct messages. Members (candidates) and the community team share /communities/<id>/hub/; a person
// who is neither gets 404, exactly like a community that does not exist. Rows come back camelCased.
import { api } from "./client";
import { camel, pageOf, toQuery } from "@/lib/communityHub";

const enc = encodeURIComponent;
const hub = (id, path = "") => `/communities/${enc(id)}/hub/${path}`;

export const communityHubApi = {
  me: async (id, { signal } = {}) => camel(await api.get(hub(id, "me/"), { signal })),
  /** Show or hide myself in the member directory (members only). */
  setDirectory: async (id, showInDirectory) => camel(await api.patch(hub(id, "me/"), { show_in_directory: showInDirectory })),

  // --- Posts ---
  /** `params`: q, kind (comma list), author ("me" or an id), pinned, official, unanswered, sort, page, pageSize. */
  async posts(id, { page = 1, pageSize = 15, ...params } = {}, { signal } = {}) {
    return pageOf(await api.get(hub(id, `posts/${toQuery({ ...params, page, page_size: pageSize })}`), { signal }));
  },
  post: async (id, postId, { signal } = {}) => camel(await api.get(hub(id, `posts/${enc(postId)}/`), { signal })),
  /**
   * `image` (a File) sends multipart/form-data; otherwise JSON. Team-only fields (job, applyUrl, closesAt,
   * notifyMembers) are ignored by the server for members.
   */
  async createPost(id, { kind, title = "", body = "", linkUrl = "", image = null, mentions = [], applyUrl = "", closesAt = null, notifyMembers = false }) {
    if (image) {
      const form = new FormData();
      form.append("kind", kind);
      if (title) form.append("title", title);
      if (body) form.append("body", body);
      form.append("image", image);
      mentions.forEach((m) => form.append("mentions", m));
      return camel(await api.post(hub(id, "posts/"), form));
    }
    const data = { kind, title, body, mentions };
    if (linkUrl) data.link_url = linkUrl;
    if (applyUrl) data.apply_url = applyUrl;
    if (closesAt) data.closes_at = closesAt;
    if (notifyMembers) data.notify_members = true;
    return camel(await api.post(hub(id, "posts/"), data));
  },
  editPost: async (id, postId, changes) => camel(await api.patch(hub(id, `posts/${enc(postId)}/`), changes)),
  deletePost: (id, postId) => api.delete(hub(id, `posts/${enc(postId)}/`)),
  removePost: (id, postId, reason) => api.post(hub(id, `posts/${enc(postId)}/remove/`), { reason }),
  pin: async (id, postId, pinned) => camel(await api.post(hub(id, `posts/${enc(postId)}/pin/`), { pinned })),
  lockComments: async (id, postId, locked) => camel(await api.post(hub(id, `posts/${enc(postId)}/lock/`), { locked })),

  // --- Comments ---
  async comments(id, postId, { page = 1, pageSize = 20 } = {}, { signal } = {}) {
    return pageOf(await api.get(hub(id, `posts/${enc(postId)}/comments/${toQuery({ page, page_size: pageSize })}`), { signal }));
  },
  addComment: async (id, postId, { body, parentId = null, mentions = [] }) =>
    camel(await api.post(hub(id, `posts/${enc(postId)}/comments/`), { body, mentions, ...(parentId ? { parent_id: parentId } : {}) })),
  editComment: async (id, commentId, body) => camel(await api.patch(hub(id, `comments/${enc(commentId)}/`), { body })),
  deleteComment: (id, commentId) => api.delete(hub(id, `comments/${enc(commentId)}/`)),
  removeComment: (id, commentId, reason) => api.post(hub(id, `comments/${enc(commentId)}/remove/`), { reason }),

  // --- Reactions (`target`: "post" or "comment") ---
  react: async (id, target, targetId, kind) => camel(await api.put(hub(id, `${target === "post" ? "posts" : "comments"}/${enc(targetId)}/reaction/`), { kind })),
  unreact: async (id, target, targetId) => camel(await api.delete(hub(id, `${target === "post" ? "posts" : "comments"}/${enc(targetId)}/reaction/`))),
  reactors: async (id, target, targetId, { signal } = {}) => camel(await api.get(hub(id, `${target === "post" ? "posts" : "comments"}/${enc(targetId)}/reaction/`), { signal })),

  // --- Group chat ---
  /** Oldest to newest within the page; `before` is a message id; `hasMore` says whether older ones exist. */
  async chat(id, { before = "", limit = "", q = "" } = {}, { signal } = {}) {
    const data = camel(await api.get(hub(id, `chat/${toQuery({ before, limit, q: q.trim() })}`), { signal }));
    return { results: data.results, hasMore: Boolean(data.hasMore) };
  },
  sendChat: async (id, { body, replyTo = null, mentions = [] }) => camel(await api.post(hub(id, "chat/"), { body, mentions, ...(replyTo ? { reply_to: replyTo } : {}) })),
  markChatRead: (id) => api.post(hub(id, "chat/read/"), undefined),
  deleteChat: (id, messageId) => api.delete(hub(id, `chat/${enc(messageId)}/`)),
  removeChat: (id, messageId, reason) => api.post(hub(id, `chat/${enc(messageId)}/remove/`), { reason }),

  // --- Members ---
  async members(id, { q = "", page = 1, pageSize = 30 } = {}, { signal } = {}) {
    return pageOf(await api.get(hub(id, `members/${toQuery({ q: q.trim(), page, page_size: pageSize })}`), { signal }));
  },
  member: async (id, userId, { signal } = {}) => camel(await api.get(hub(id, `members/${enc(userId)}/`), { signal })),
  restrict: async (id, userId, { reason, days = null }) => camel(await api.post(hub(id, `members/${enc(userId)}/restrict/`), { reason, ...(days ? { days: Number(days) } : {}) })),
  unrestrict: async (id, userId) => camel(await api.post(hub(id, `members/${enc(userId)}/unrestrict/`), undefined)),

  // --- Reports ---
  /** Team only. The reporter is never named. `status`: open (default), reviewing, dismissed, actioned. */
  async reports(id, { status = "", page = 1 } = {}, { signal } = {}) {
    return pageOf(await api.get(hub(id, `reports/${toQuery({ status, page })}`), { signal }));
  },
  /** 201 for a new report, 200 with the first one when the same thing was reported within a day. 400 `own_content`. */
  report: async (id, { targetType, targetId, reason }) => camel(await api.post(hub(id, "reports/"), { target_type: targetType, target_id: targetId, reason })),
};

const dm = "/candidate/community-dms/";

/** Direct messages and blocking, candidate to candidate. Someone else's conversation is 404. */
export const directMessagesApi = {
  async threads({ page = 1 } = {}, { signal } = {}) {
    return pageOf(await api.get(`${dm}${toQuery({ page, page_size: 30 })}`, { signal }));
  },
  /** Opens (or reuses) the conversation and sends the first message. 404 unless you share a community. */
  start: async (userId, body) => camel(await api.post(dm, { user_id: userId, body })),
  unread: async ({ signal } = {}) => (await api.get(`${dm}unread/`, { signal })).unread,
  async messages(threadId, { before = "", limit = "" } = {}, { signal } = {}) {
    const data = camel(await api.get(`${dm}${enc(threadId)}/messages/${toQuery({ before, limit })}`, { signal }));
    return { results: data.results, hasMore: Boolean(data.hasMore), other: data.other, canMessage: Boolean(data.canMessage) };
  },
  send: async (threadId, body) => camel(await api.post(`${dm}${enc(threadId)}/messages/`, { body })),
  markRead: (threadId) => api.post(`${dm}${enc(threadId)}/read/`, undefined),

  blocked: async ({ signal } = {}) => camel(await api.get("/candidate/community-blocks/", { signal })),
  block: async (userId) => camel(await api.post("/candidate/community-blocks/", { user_id: userId })),
  unblock: (userId) => api.delete(`/candidate/community-blocks/${enc(userId)}/`),
};
