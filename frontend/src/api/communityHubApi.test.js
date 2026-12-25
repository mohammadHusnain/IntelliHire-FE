import { describe, expect, it } from "vitest";
import { server } from "@/test/server";
import { bearer, json, paged, route } from "@/test/fixtures";
import { HUB, apiDirectMessage, apiHubComment, apiHubMessage, apiHubPost, apiMe, apiProfile, apiThread } from "@/test/hubFixtures";
import { setTokens } from "./tokenStorage";
import { communityHubApi, directMessagesApi } from "./communityHubApi";

const signedIn = () => setTokens({ access: "access-token", refresh: "refresh-token" });
const params = (request) => Object.fromEntries(new URL(request.url).searchParams);
const noContent = () => new Response(null, { status: 204 });

describe("communityHubApi: reading", () => {
  it("camelCases /me/ and sends the session", async () => {
    signedIn();
    let authorization;
    server.use(route.get(`${HUB}/me/`, ({ request }) => ((authorization = bearer(request)), json(apiMe({ unread_chat: 4 })))));
    const me = await communityHubApi.me("com-1");
    expect(authorization).toBe("Bearer access-token");
    expect(me).toMatchObject({ userId: "u-me", role: "member", unreadChat: 4, postKinds: ["text", "question", "resource", "image"] });
    expect(me.limits.chatChars).toBe(1000);
  });

  it("asks for the feed with the filters it was given and no empty ones", async () => {
    signedIn();
    let seen;
    server.use(route.get(`${HUB}/posts/`, ({ request }) => ((seen = params(request)), paged([apiHubPost()]))));
    const page = await communityHubApi.posts("com-1", { kind: "question", unanswered: "true", q: "", sort: "popular" });
    expect(seen).toEqual({ kind: "question", unanswered: "true", sort: "popular", page: "1", page_size: "15" });
    expect(page.results[0]).toMatchObject({ id: "post-1", isPinned: false, commentCount: 0, author: { fullName: "Bob Ahmed" } });
  });

  it("reads a thread of comments with replies", async () => {
    signedIn();
    server.use(route.get(`${HUB}/posts/post-1/comments/`, () => paged([apiHubComment({ replies: [apiHubComment({ id: "c-2", parent_id: "c-1" })] })])));
    const page = await communityHubApi.comments("com-1", "post-1");
    expect(page.results[0].replies[0]).toMatchObject({ id: "c-2", parentId: "c-1" });
  });

  it("pages the chat backwards with before and reports whether older messages exist", async () => {
    signedIn();
    let seen;
    server.use(route.get(`${HUB}/chat/`, ({ request }) => ((seen = params(request)), json({ results: [apiHubMessage()], has_more: true }))));
    const page = await communityHubApi.chat("com-1", { before: "m-9", q: " hi " });
    expect(seen).toEqual({ before: "m-9", q: "hi" });
    expect(page).toMatchObject({ hasMore: true, results: [{ id: "m-1", sender: { fullName: "Carol Shah" } }] });
  });

  it("reads a profile without contact details", async () => {
    signedIn();
    server.use(route.get(`${HUB}/members/u-bob/`, () => json(apiProfile())));
    const person = await communityHubApi.member("com-1", "u-bob");
    expect(person).toMatchObject({ canMessage: true, counts: { posts: 2, comments: 5 } });
    expect(JSON.stringify(person)).not.toMatch(/email|phone/i);
  });
});

describe("communityHubApi: writing", () => {
  it("creates a text post as JSON with the server's field names", async () => {
    signedIn();
    let body;
    server.use(route.post(`${HUB}/posts/`, async ({ request }) => ((body = await request.json()), json(apiHubPost(), 201))));
    await communityHubApi.createPost("com-1", { kind: "resource", title: "Guide", body: "", linkUrl: "https://example.com", mentions: ["u-bob"] });
    expect(body).toEqual({ kind: "resource", title: "Guide", body: "", mentions: ["u-bob"], link_url: "https://example.com" });
  });

  it("sends an image post as multipart and the team's extras as snake_case", async () => {
    signedIn();
    let form;
    let body;
    server.use(
      route.post(`${HUB}/posts/`, async ({ request }) => {
        if ((request.headers.get("content-type") || "").startsWith("multipart/form-data")) form = await request.formData();
        else body = await request.json();
        return json(apiHubPost(), 201);
      }),
    );
    const file = new File([new Uint8Array([137, 80, 78, 71])], "pic.png", { type: "image/png" });
    await communityHubApi.createPost("com-1", { kind: "image", title: "Booth", image: file, mentions: ["u-bob"] });
    expect(form.get("kind")).toBe("image");
    expect(form.get("title")).toBe("Booth");
    expect(form.get("image").size).toBe(4); // the file itself travels
    expect(form.getAll("mentions")).toEqual(["u-bob"]);
    await communityHubApi.createPost("com-1", { kind: "job", title: "Engineer", body: "Apply", applyUrl: "https://a.example", closesAt: "2026-12-31T00:00:00Z", notifyMembers: true });
    expect(body).toMatchObject({ kind: "job", apply_url: "https://a.example", closes_at: "2026-12-31T00:00:00Z", notify_members: true });
  });

  it("reacts with PUT, takes it back with DELETE, on posts and comments", async () => {
    signedIn();
    const calls = [];
    server.use(
      route.put(`${HUB}/posts/post-1/reaction/`, async ({ request }) => (calls.push(["PUT post", await request.json()]), json({ counts: { love: 1 }, total: 1, mine: "love" }))),
      route.delete(`${HUB}/comments/c-1/reaction/`, () => (calls.push(["DELETE comment"]), json({ counts: {}, total: 0, mine: null }))),
    );
    expect(await communityHubApi.react("com-1", "post", "post-1", "love")).toEqual({ counts: { love: 1 }, total: 1, mine: "love" });
    await communityHubApi.unreact("com-1", "comment", "c-1");
    expect(calls).toEqual([["PUT post", { kind: "love" }], ["DELETE comment"]]);
  });

  it("comments and replies with parent_id and mentions", async () => {
    signedIn();
    const bodies = [];
    server.use(route.post(`${HUB}/posts/post-1/comments/`, async ({ request }) => (bodies.push(await request.json()), json(apiHubComment(), 201))));
    await communityHubApi.addComment("com-1", "post-1", { body: "Nice" });
    await communityHubApi.addComment("com-1", "post-1", { body: "Thanks", parentId: "c-1", mentions: ["u-bob"] });
    expect(bodies).toEqual([{ body: "Nice", mentions: [] }, { body: "Thanks", mentions: ["u-bob"], parent_id: "c-1" }]);
  });

  it("moderates with a reason and restricts for a number of days", async () => {
    signedIn();
    const calls = [];
    server.use(
      route.post(`${HUB}/posts/post-1/remove/`, async ({ request }) => (calls.push(["remove post", await request.json()]), noContent())),
      route.post(`${HUB}/comments/c-1/remove/`, async ({ request }) => (calls.push(["remove comment", await request.json()]), noContent())),
      route.post(`${HUB}/chat/m-1/remove/`, async ({ request }) => (calls.push(["remove chat", await request.json()]), noContent())),
      route.post(`${HUB}/posts/post-1/pin/`, async ({ request }) => (calls.push(["pin", await request.json()]), json(apiHubPost({ is_pinned: true })))),
      route.post(`${HUB}/members/u-bob/restrict/`, async ({ request }) => (calls.push(["restrict", await request.json()]), json(apiProfile()))),
    );
    await communityHubApi.removePost("com-1", "post-1", "Spam");
    await communityHubApi.removeComment("com-1", "c-1", "Rude");
    await communityHubApi.removeChat("com-1", "m-1", "Off topic");
    expect((await communityHubApi.pin("com-1", "post-1", true)).isPinned).toBe(true);
    await communityHubApi.restrict("com-1", "u-bob", { reason: "Spam", days: "7" });
    await communityHubApi.restrict("com-1", "u-bob", { reason: "Again", days: null });
    expect(calls).toEqual([
      ["remove post", { reason: "Spam" }],
      ["remove comment", { reason: "Rude" }],
      ["remove chat", { reason: "Off topic" }],
      ["pin", { pinned: true }],
      ["restrict", { reason: "Spam", days: 7 }],
      ["restrict", { reason: "Again" }],
    ]);
  });

  it("reports with target_type and target_id", async () => {
    signedIn();
    let body;
    server.use(route.post(`${HUB}/reports/`, async ({ request }) => ((body = await request.json()), json({ id: "flag-1", status: "open" }, 201))));
    await communityHubApi.report("com-1", { targetType: "message", targetId: "m-1", reason: "Abusive" });
    expect(body).toEqual({ target_type: "message", target_id: "m-1", reason: "Abusive" });
  });

  it("sends chat with a reply target", async () => {
    signedIn();
    let body;
    server.use(route.post(`${HUB}/chat/`, async ({ request }) => ((body = await request.json()), json(apiHubMessage(), 201))));
    await communityHubApi.sendChat("com-1", { body: "hi", replyTo: "m-0" });
    expect(body).toEqual({ body: "hi", mentions: [], reply_to: "m-0" });
  });
});

describe("directMessagesApi", () => {
  it("lists conversations, starts one, reads and sends", async () => {
    signedIn();
    const calls = [];
    server.use(
      route.get("/candidate/community-dms/", () => paged([apiThread()])),
      route.post("/candidate/community-dms/", async ({ request }) => (calls.push(await request.json()), json({ thread_id: "t-1", message: apiDirectMessage() }, 201))),
      route.get("/candidate/community-dms/unread/", () => json({ unread: 3 })),
      route.get("/candidate/community-dms/t-1/messages/", () => json({ results: [apiDirectMessage()], has_more: false, other: { id: "u-bob", full_name: "Bob Ahmed" }, can_message: true })),
      route.post("/candidate/community-dms/t-1/messages/", async ({ request }) => (calls.push(await request.json()), json(apiDirectMessage({ id: "dm-2" }), 201))),
      route.post("/candidate/community-dms/t-1/read/", () => json({ read: 1 })),
    );
    expect((await directMessagesApi.threads()).results[0]).toMatchObject({ id: "t-1", unread: 1, other: { fullName: "Bob Ahmed" }, lastMessage: { senderId: "u-bob" } });
    expect(await directMessagesApi.start("u-bob", "Hello")).toMatchObject({ threadId: "t-1" });
    expect(await directMessagesApi.unread()).toBe(3);
    expect(await directMessagesApi.messages("t-1")).toMatchObject({ canMessage: true, hasMore: false, other: { fullName: "Bob Ahmed" } });
    await directMessagesApi.send("t-1", "Again");
    expect(await directMessagesApi.markRead("t-1")).toEqual({ read: 1 });
    expect(calls).toEqual([{ user_id: "u-bob", body: "Hello" }, { body: "Again" }]);
  });

  it("blocks, lists and unblocks", async () => {
    signedIn();
    const calls = [];
    server.use(
      route.post("/candidate/community-blocks/", async ({ request }) => (calls.push(await request.json()), json({ id: "u-bob", full_name: "Bob Ahmed" }, 201))),
      route.get("/candidate/community-blocks/", () => json([{ id: "u-bob", full_name: "Bob Ahmed" }])),
      route.delete("/candidate/community-blocks/u-bob/", () => (calls.push("unblock"), noContent())),
    );
    expect((await directMessagesApi.block("u-bob")).fullName).toBe("Bob Ahmed");
    expect((await directMessagesApi.blocked())[0].id).toBe("u-bob");
    await directMessagesApi.unblock("u-bob");
    expect(calls).toEqual([{ user_id: "u-bob" }, "unblock"]);
  });
});
