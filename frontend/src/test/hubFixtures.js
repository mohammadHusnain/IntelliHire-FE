// Community 2.0 (the hub) as the server sends it: snake_case, exactly the shapes of `services/shape.py`.
import { vi } from "vitest";

export const HUB = "/communities/com-1/hub";

export const apiPerson = (overrides = {}) => ({ id: "u-bob", full_name: "Bob Ahmed", headline: "Backend engineer", avatar_url: "", role: "member", label: "", ...overrides });
export const apiTeamPerson = (overrides = {}) => apiPerson({ id: "u-team", full_name: "Ali Khan", headline: "", role: "team", label: "Acme", ...overrides });

export const apiMe = (overrides = {}) => ({
  user_id: "u-me",
  role: "member",
  community: { id: "com-1", name: "NUST Computer Science 2026", status: "active", company: "Acme" },
  post_kinds: ["text", "question", "resource", "image"],
  can_moderate: false,
  read_only: false,
  restriction: null,
  show_in_directory: true,
  unread_chat: 0,
  limits: { post_chars: 5000, comment_chars: 2000, chat_chars: 1000, dm_chars: 2000, pins: 3, mentions: 10 },
  ...overrides,
});
export const apiTeamMe = (overrides = {}) =>
  apiMe({ user_id: "u-team", role: "team", post_kinds: ["text", "question", "resource", "image", "job", "internship", "event", "announcement"], can_moderate: true, ...overrides });

export const noReactions = { counts: {}, total: 0, mine: null };

export const apiHubPost = (overrides = {}) => ({
  id: "post-1",
  community_id: "com-1",
  kind: "text",
  official: false,
  title: "",
  body: "Anyone going to the career fair?",
  link_url: "",
  image_url: "",
  job_id: null,
  apply_url: "",
  closes_at: null,
  closed: false,
  status: "published",
  is_pinned: false,
  comments_locked: false,
  author: apiPerson(),
  mentions: [],
  created_at: new Date(Date.now() - 5 * 60000).toISOString(),
  edited_at: null,
  comment_count: 0,
  reactions: noReactions,
  responded: false,
  interested_count: null,
  permissions: { can_edit: false, can_delete: false, can_remove: false, can_pin: false },
  ...overrides,
});

export const apiHubComment = (overrides = {}) => ({
  id: "c-1",
  post_id: "post-1",
  parent_id: null,
  status: "visible",
  author: apiPerson({ id: "u-carol", full_name: "Carol Shah" }),
  body: "I will be there.",
  mentions: [],
  reply_to: null,
  removed_notice: "",
  created_at: new Date(Date.now() - 3 * 60000).toISOString(),
  edited_at: null,
  reactions: noReactions,
  permissions: { can_edit: false, can_delete: false, can_remove: false },
  replies: [],
  ...overrides,
});

export const apiHubMessage = (overrides = {}) => ({
  id: "m-1",
  community_id: "com-1",
  sender: apiPerson({ id: "u-carol", full_name: "Carol Shah" }),
  body: "Hello everyone",
  mentions: [],
  created_at: new Date(Date.now() - 2 * 60000).toISOString(),
  reply_to: null,
  ...overrides,
});

export const apiDirectoryRow = (overrides = {}) => ({ ...apiPerson(), joined_at: "2026-02-01T10:00:00Z", is_me: false, ...overrides });

export const apiProfile = (overrides = {}) => ({
  ...apiPerson(),
  joined_at: "2026-02-01T10:00:00Z",
  bio: "I like distributed systems.",
  location: "Lahore",
  skills: ["Python", "Go"],
  institution: "NUST",
  degree: "BS Computer Science",
  counts: { posts: 2, comments: 5 },
  can_message: true,
  blocked: false,
  ...overrides,
});

export const apiReport = (overrides = {}) => ({
  id: "flag-1",
  target_type: "post",
  target_id: "post-1",
  reason: "Spam",
  status: "open",
  created_at: new Date(Date.now() - 60000).toISOString(),
  preview: { exists: true, text: "Buy followers now", author: "Bob Ahmed", removed: false },
  ...overrides,
});

export const apiThread = (overrides = {}) => ({
  id: "t-1",
  other: apiPerson(),
  unread: 1,
  last_message_at: new Date(Date.now() - 60000).toISOString(),
  last_message: { body: "See you at the fair", sender_id: "u-bob", created_at: new Date(Date.now() - 60000).toISOString() },
  can_message: true,
  ...overrides,
});

export const apiDirectMessage = (overrides = {}) => ({ id: "dm-1", thread_id: "t-1", sender_id: "u-bob", body: "See you at the fair", created_at: new Date(Date.now() - 60000).toISOString(), read_at: null, ...overrides });

/** A WebSocket the test controls: nothing connects, `open()` and `receive()` play the server. */
export class FakeSocket {
  static instances = [];

  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.sent = [];
    FakeSocket.instances.push(this);
  }

  send(data) {
    this.sent.push(JSON.parse(data));
  }

  close() {
    this.readyState = 3;
  }

  open() {
    this.readyState = 1;
    this.onopen?.();
  }

  receive(message) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }

  drop() {
    this.readyState = 3;
    this.onclose?.({});
  }
}

export const installFakeSocket = () => {
  FakeSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  return FakeSocket;
};

/** The latest socket, signed in and ready (the server answered the auth frame). */
export const readySocket = (communities = ["com-1"]) => {
  const socket = FakeSocket.instances.at(-1);
  socket.open();
  socket.receive({ event: "ready", data: { communities } });
  return socket;
};
