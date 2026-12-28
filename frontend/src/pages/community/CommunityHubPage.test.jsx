import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { server } from "@/test/server";
import { choose } from "@/test/utils";
import { detail, json, paged, route } from "@/test/fixtures";
import {
  FakeSocket,
  HUB,
  apiDirectoryRow,
  apiHubComment,
  apiHubMessage,
  apiHubPost,
  apiMe,
  apiProfile,
  apiReport,
  apiTeamMe,
  apiTeamPerson,
  installFakeSocket,
  noReactions,
  readySocket,
} from "@/test/hubFixtures";
import { setTokens } from "@/api/tokenStorage";
import { useAuthStore } from "@/store/authStore";
import { useToastStore } from "@/store/toastStore";
import CommunityHubPage from "./CommunityHubPage";

const toasts = () => useToastStore.getState().toasts.map((t) => t.title);
const own = { can_edit: true, can_delete: true, can_remove: false, can_pin: false };
const moderator = { can_edit: false, can_delete: false, can_remove: true, can_pin: true };

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

/** The hub with a quiet server: `handlers` add to or replace what a test cares about. */
function mount({ me = apiMe(), posts = [], chat = [], url = "/candidate/communities/com-1", handlers = [] } = {}) {
  setTokens({ access: "a", refresh: "r" });
  useAuthStore.setState({ isAuthenticated: true, isInitialized: true, user: { id: "u-me", role: "candidate", status: "active", name: "Me", email: "me@example.com" } });
  server.use(
    ...handlers,
    route.get(`${HUB}/me/`, () => json(me)),
    route.get(`${HUB}/posts/`, () => paged(posts)),
    route.get(`${HUB}/chat/`, () => json({ results: chat, has_more: false })),
    route.post(`${HUB}/chat/read/`, () => new Response(null, { status: 204 })),
    route.get(`${HUB}/members/`, () => paged([apiDirectoryRow()])),
    route.get(`${HUB}/reports/`, () => paged([])),
  );
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/candidate/communities/:communityId" element={<CommunityHubPage />} />
        <Route path="/company/community/:communityId/hub" element={<CommunityHubPage />} />
        <Route path="/candidate/community-messages" element={null} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );
}

const noContent = () => new Response(null, { status: 204 });

/** The server speaks: waits for the page to have opened its socket, signs it in, then delivers `message`. */
const serverSends = async (message) => {
  await waitFor(() => expect(FakeSocket.instances.length).toBeGreaterThan(0));
  act(() => {
    readySocket().receive(message);
  });
};

beforeEach(() => {
  installFakeSocket();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("CommunityHubPage: opening", () => {
  it("tells someone who is not a member that the community is not open to them", async () => {
    mount({ handlers: [route.get(`${HUB}/me/`, () => detail(404, "Not found.", "not_found"))] });
    expect(await screen.findByText("This community is not open to you")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to communities/i })).toHaveAttribute("href", "/candidate/communities");
  });

  it("shows the community, its feed and the tabs a member has, without the team's reports", async () => {
    mount({ posts: [apiHubPost()] });
    expect(await screen.findByRole("heading", { name: "NUST Computer Science 2026" })).toBeInTheDocument();
    expect(await screen.findByText("Anyone going to the career fair?")).toBeInTheDocument();
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(tabs).toEqual(["Feed", "Chat", "Members"]);
    expect(screen.getByRole("link", { name: /private messages/i })).toHaveAttribute("href", "/candidate/community-messages");
  });

  it("says when nothing has been posted", async () => {
    mount();
    expect(await screen.findByText("Nothing posted yet")).toBeInTheDocument();
  });

  it("shows Live once the socket is ready and says plainly when it is not", async () => {
    mount();
    expect(await screen.findByText("Connecting…")).toBeInTheDocument();
    await waitFor(() => expect(FakeSocket.instances.length).toBeGreaterThan(0));
    act(() => {
      readySocket();
    });
    expect(await screen.findByText("Live")).toBeInTheDocument();
    act(() => FakeSocket.instances[0].drop());
    expect(await screen.findByText(/Not live: refreshing every 20 seconds/)).toBeInTheDocument();
  });

  it("explains an archived community and takes the composer away", async () => {
    mount({ me: apiMe({ read_only: true }), posts: [apiHubPost()] });
    expect((await screen.findAllByText("This community is archived, so it is read-only.")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("form", { name: "Write a post" })).not.toBeInTheDocument();
    expect(await screen.findByText("Anyone going to the career fair?")).toBeInTheDocument();
  });

  it("explains a restriction, with the reason, and still lets the member read", async () => {
    mount({ me: apiMe({ restriction: { until: "2026-12-31T00:00:00Z", reason: "Spam links" } }), posts: [apiHubPost()] });
    expect((await screen.findAllByText(/restricted your account/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Reason: Spam links/).length).toBeGreaterThan(0);
    expect(screen.queryByRole("form", { name: "Write a post" })).not.toBeInTheDocument();
    expect(await screen.findByText("Anyone going to the career fair?")).toBeInTheDocument();
  });
});

describe("CommunityHubPage: the feed", () => {
  it("offers a member the member kinds only, and asks for a title on a question", async () => {
    mount();
    const form = await screen.findByRole("form", { name: "Write a post" });
    const kinds = within(within(form).getByRole("group", { name: "Kind of post" })).getAllByRole("button").map((b) => b.textContent);
    expect(kinds).toEqual(["Discussion", "Question", "Resource", "Image"]);
    expect(within(form).queryByLabelText("Title")).not.toBeInTheDocument();
    await userEvent.setup().click(within(form).getByRole("button", { name: "Question" }));
    expect(within(form).getByLabelText("Title")).toBeInTheDocument();
  });

  it("posts a discussion and shows the feed again", async () => {
    let body;
    let calls = 0;
    mount({
      handlers: [
        route.post(`${HUB}/posts/`, async ({ request }) => ((body = await request.json()), json(apiHubPost(), 201))),
        route.get(`${HUB}/posts/`, () => (calls++ ? paged([apiHubPost({ body: "Hello all" })]) : paged([]))),
      ],
    });
    const user = userEvent.setup();
    const form = await screen.findByRole("form", { name: "Write a post" });
    await user.type(within(form).getByLabelText("Text"), "  Hello all ");
    await user.click(within(form).getByRole("button", { name: "Post" }));
    await waitFor(() => expect(body).toEqual({ kind: "text", title: "", body: "Hello all", mentions: [] }));
    expect(await screen.findByText("Hello all")).toBeInTheDocument();
    expect(toasts()).toContain("Posted");
  });

  it("shows the server's own words when a post is refused", async () => {
    mount({ handlers: [route.post(`${HUB}/posts/`, () => json({ title: ["This field is required."] }, 400))] });
    const user = userEvent.setup();
    const form = await screen.findByRole("form", { name: "Write a post" });
    await user.click(within(form).getByRole("button", { name: "Question" }));
    await user.click(within(form).getByRole("button", { name: "Post" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent(/required/i);
  });

  it("asks the server for the chosen view, search and sort", async () => {
    const seen = [];
    mount({ handlers: [route.get(`${HUB}/posts/`, ({ request }) => (seen.push(Object.fromEntries(new URL(request.url).searchParams)), paged([])))] });
    const user = userEvent.setup();
    await screen.findByText("Nothing posted yet");
    await user.click(screen.getByRole("button", { name: "Unanswered" }));
    await waitFor(() => expect(seen.at(-1)).toMatchObject({ kind: "question", unanswered: "true" }));
    await choose(user, screen.getByLabelText("Sort posts"), "popular");
    await waitFor(() => expect(seen.at(-1)).toMatchObject({ sort: "popular" }));
    await user.click(screen.getByRole("button", { name: "Everything" }));
    await user.type(screen.getByPlaceholderText(/Search posts/), "career");
    await waitFor(() => expect(seen.at(-1)).toMatchObject({ q: "career", sort: "popular" }), { timeout: 3000 });
    expect(seen.at(-1)).not.toHaveProperty("kind");
    expect(await screen.findByText("Nothing matches")).toBeInTheDocument();
  });

  it("puts a new post by someone else behind a button instead of moving the page", async () => {
    let calls = 0;
    mount({ handlers: [route.get(`${HUB}/posts/`, () => (calls++ ? paged([apiHubPost({ id: "post-2", body: "Fresh news" }), apiHubPost()]) : paged([apiHubPost()])))] });
    await screen.findByText("Anyone going to the career fair?");
    await serverSends({ event: "post.created", data: { community_id: "com-1", author_id: "u-bob", post_id: "post-2" } });
    const button = await screen.findByRole("button", { name: "Show 1 new post" });
    expect(screen.queryByText("Fresh news")).not.toBeInTheDocument();
    await userEvent.setup().click(button);
    expect(await screen.findByText("Fresh news")).toBeInTheDocument();
  });

  it("drops a post the moment it is removed", async () => {
    mount({ posts: [apiHubPost()] });
    await screen.findByText("Anyone going to the career fair?");
    await serverSends({ event: "post.removed", data: { community_id: "com-1", post_id: "post-1" } });
    await waitFor(() => expect(screen.queryByText("Anyone going to the career fair?")).not.toBeInTheDocument());
  });

  it("shows more posts when the server has them", async () => {
    mount({
      handlers: [
        route.get(`${HUB}/posts/`, ({ request }) =>
          new URL(request.url).searchParams.get("page") === "2"
            ? paged([apiHubPost({ id: "post-2", body: "Older post" })])
            : paged([apiHubPost()], { next: "http://api.test/api/next" }),
        ),
      ],
    });
    await screen.findByText("Anyone going to the career fair?");
    await userEvent.setup().click(screen.getByRole("button", { name: "Show more posts" }));
    expect(await screen.findByText("Older post")).toBeInTheDocument();
    expect(screen.getByText("Anyone going to the career fair?")).toBeInTheDocument();
  });

  it("opens a post a notification linked to, with its comments", async () => {
    mount({
      url: "/candidate/communities/com-1?post=post-9",
      posts: [apiHubPost()],
      handlers: [
        route.get(`${HUB}/posts/post-9/`, () => json(apiHubPost({ id: "post-9", body: "You were mentioned here" }))),
        route.get(`${HUB}/posts/post-9/comments/`, () => paged([apiHubComment({ post_id: "post-9", body: "Welcome" })])),
      ],
    });
    expect(await screen.findByText("Linked post")).toBeInTheDocument();
    expect(await screen.findByText("You were mentioned here")).toBeInTheDocument();
    expect(await screen.findByText("Welcome")).toBeInTheDocument();
  });
});

describe("CommunityHubPage: one post", () => {
  it("reacts, and takes the reaction back", async () => {
    const calls = [];
    mount({
      posts: [apiHubPost()],
      handlers: [
        route.put(`${HUB}/posts/post-1/reaction/`, async ({ request }) => (calls.push(["PUT", (await request.json()).kind]), json({ counts: { love: 1 }, total: 1, mine: "love" }))),
        route.delete(`${HUB}/posts/post-1/reaction/`, () => (calls.push(["DELETE"]), json(noReactions))),
      ],
    });
    const user = userEvent.setup();
    await screen.findByText("Anyone going to the career fair?");
    await user.click(screen.getByRole("button", { name: "React" }));
    await user.click(screen.getByRole("button", { name: "Love" }));
    expect(await screen.findByRole("button", { name: /Love/ })).toHaveAttribute("aria-haspopup", "true");
    await user.click(screen.getByRole("button", { name: /Love/ }));
    await user.click(screen.getByRole("button", { name: "Love", pressed: true }));
    await waitFor(() => expect(calls).toEqual([["PUT", "love"], ["DELETE"]]));
    expect(await screen.findByRole("button", { name: "React" })).toBeInTheDocument();
  });

  it("shows who reacted, one kind at a time, and opens a person's profile", async () => {
    const reacted = (id, full_name, kind) => ({ user: { ...apiTeamPerson(), id, full_name, role: "member", label: "" }, kind, created_at: new Date().toISOString() });
    mount({
      posts: [apiHubPost({ reactions: { counts: { like: 1, love: 1 }, total: 2, mine: null } })],
      handlers: [
        route.get(`${HUB}/posts/post-1/reaction/`, () => json([reacted("u-bob", "Bob Ahmed", "love"), reacted("u-carol", "Carol Shah", "like")])),
        route.get(`${HUB}/members/u-bob/`, () => json(apiProfile())),
      ],
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "2 reactions, see who reacted" }));
    const drawer = await screen.findByRole("dialog", { name: "Reactions" });
    expect(await within(drawer).findByText("Carol Shah")).toBeInTheDocument();
    await user.click(within(drawer).getByRole("button", { name: /Love 1/ }));
    expect(within(drawer).queryByText("Carol Shah")).not.toBeInTheDocument();
    await user.click(within(drawer).getByRole("button", { name: "View Bob Ahmed" }));
    expect(await screen.findByRole("dialog", { name: "Bob Ahmed" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Reactions" })).not.toBeInTheDocument();
  });

  it("offers no list when nobody has reacted, and a retry when the list fails", async () => {
    mount({ posts: [apiHubPost(), apiHubPost({ id: "post-2", body: "Second", reactions: { counts: { like: 1 }, total: 1, mine: null } })], handlers: [route.get(`${HUB}/posts/post-2/reaction/`, () => detail(500, "Broken", "error"))] });
    const user = userEvent.setup();
    await screen.findByText("Second");
    expect(screen.getAllByRole("button", { name: /see who reacted/ })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "1 reaction, see who reacted" }));
    expect(await within(screen.getByRole("dialog", { name: "Reactions" })).findByRole("alert")).toBeInTheDocument();
  });

  it("reads the comments, adds one and replies to another", async () => {
    const bodies = [];
    mount({
      posts: [apiHubPost({ comment_count: 1 })],
      handlers: [
        route.get(`${HUB}/posts/post-1/comments/`, () => paged([apiHubComment({ replies: [apiHubComment({ id: "c-2", parent_id: "c-1", body: "Me too", author: { id: "u-dan", full_name: "Dan Lee", headline: "", avatar_url: "", role: "member", label: "" } })] })])),
        route.post(`${HUB}/posts/post-1/comments/`, async ({ request }) => {
          const body = await request.json();
          bodies.push(body);
          return json(apiHubComment({ id: `c-${bodies.length + 2}`, body: body.body, parent_id: body.parent_id || null, author: { id: "u-me", full_name: "Me Myself", headline: "", avatar_url: "", role: "member", label: "" } }), 201);
        }),
      ],
    });
    const user = userEvent.setup();
    await screen.findByText("Anyone going to the career fair?");
    await user.click(screen.getByRole("button", { name: /1 comment/ }));
    expect(await screen.findByText("I will be there.")).toBeInTheDocument();
    expect(screen.getByText("Me too")).toBeInTheDocument();

    const form = screen.getByRole("form", { name: "Write a comment" });
    await user.type(within(form).getByLabelText("Comment"), "Count me in");
    await user.click(within(form).getByRole("button", { name: "Send comment" }));
    expect(await screen.findByText("Count me in")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /2 comments/ })).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: /^Reply$/ })[0]);
    expect(within(form).getByText("Carol Shah")).toBeInTheDocument();
    await user.type(within(form).getByLabelText("Comment"), "See you there");
    await user.click(within(form).getByRole("button", { name: "Send comment" }));
    expect(await screen.findByText("See you there")).toBeInTheDocument();
    expect(bodies).toEqual([
      { body: "Count me in", mentions: [] },
      { body: "See you there", mentions: [], parent_id: "c-1" },
    ]);
  });

  it("reports someone else's post without naming the reporter anywhere", async () => {
    let body;
    mount({ posts: [apiHubPost()], handlers: [route.post(`${HUB}/reports/`, async ({ request }) => ((body = await request.json()), json({ id: "flag-1", status: "open" }, 201)))] });
    const user = userEvent.setup();
    await screen.findByText("Anyone going to the career fair?");
    await user.click(screen.getByRole("button", { name: "Post actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Report" }));
    const drawer = await screen.findByRole("dialog", { name: /Report this post/ });
    await user.click(within(drawer).getByRole("button", { name: "Send report" }));
    expect(await within(drawer).findByText("Write a reason first.")).toBeInTheDocument();
    await user.type(within(drawer).getByLabelText("What is wrong?"), "Spam");
    await user.click(within(drawer).getByRole("button", { name: "Send report" }));
    await waitFor(() => expect(body).toEqual({ target_type: "post", target_id: "post-1", reason: "Spam" }));
    await waitFor(() => expect(toasts()).toContain("Reported"));
    expect(screen.queryByRole("dialog", { name: /Report this post/ })).not.toBeInTheDocument();
  });

  it("lets the author delete their post after a confirmation", async () => {
    let deleted = false;
    mount({ posts: [apiHubPost({ author: { id: "u-me", full_name: "Me Myself", headline: "", avatar_url: "", role: "member", label: "" }, permissions: own })], handlers: [route.delete(`${HUB}/posts/post-1/`, () => ((deleted = true), noContent()))] });
    const user = userEvent.setup();
    await screen.findByText("Anyone going to the career fair?");
    await user.click(screen.getByRole("button", { name: "Post actions" }));
    expect(screen.queryByRole("menuitem", { name: "Report" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    await user.click(within(await screen.findByRole("dialog", { name: /Delete your post/ })).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleted).toBe(true));
    await waitFor(() => expect(screen.queryByText("Anyone going to the career fair?")).not.toBeInTheDocument());
  });

  it("lets the author edit their post", async () => {
    let body;
    mount({
      posts: [apiHubPost({ permissions: own })],
      handlers: [route.patch(`${HUB}/posts/post-1/`, async ({ request }) => ((body = await request.json()), json(apiHubPost({ body: "Edited text", edited_at: new Date().toISOString(), permissions: own }))))],
    });
    const user = userEvent.setup();
    await screen.findByText("Anyone going to the career fair?");
    await user.click(screen.getByRole("button", { name: "Post actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Edit" }));
    const box = screen.getByLabelText("Edit text");
    await user.clear(box);
    await user.type(box, "Edited text");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Edited text")).toBeInTheDocument();
    expect(body).toEqual({ body: "Edited text" });
    expect(screen.getByText(/edited/)).toBeInTheDocument();
  });

  it("lets a member say they are interested in an official post", async () => {
    let said;
    mount({
      posts: [apiHubPost({ id: "post-7", kind: "job", official: true, title: "Backend intern", body: "Apply now", author: apiTeamPerson() })],
      handlers: [route.post("/candidate/community-posts/post-7/respond/", async ({ request }) => ((said = await request.json()), json({}, 201)))],
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /i am interested/i }));
    const drawer = await screen.findByRole("dialog", { name: "Show interest" });
    await user.type(within(drawer).getByLabelText(/Message/), "Keen");
    await user.click(within(drawer).getByRole("button", { name: /^Send$/ }));
    await waitFor(() => expect(said).toMatchObject({ message: "Keen" }));
    expect(await screen.findByText("You showed interest")).toBeInTheDocument();
  });

  it("never turns an unsafe link into a link", async () => {
    mount({ posts: [apiHubPost({ kind: "resource", title: "Guide", link_url: "javascript:alert(1)" })] });
    await screen.findByText("Guide");
    expect(screen.queryByRole("link", { name: /javascript/ })).not.toBeInTheDocument();
  });
});

describe("CommunityHubPage: the chat", () => {
  const openChat = async (user) => user.click(await screen.findByRole("tab", { name: /Chat/ }));

  it("shows the room, sends a message and puts it at the bottom", async () => {
    let body;
    mount({
      chat: [apiHubMessage()],
      handlers: [route.post(`${HUB}/chat/`, async ({ request }) => ((body = await request.json()), json(apiHubMessage({ id: "m-2", body: body.body, sender: { id: "u-me", full_name: "Me Myself", headline: "", avatar_url: "", role: "member", label: "" } }), 201)))],
    });
    const user = userEvent.setup();
    await openChat(user);
    expect(await screen.findByText("Hello everyone")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Message"), "Hi there{Enter}");
    expect(await screen.findByText("Hi there")).toBeInTheDocument();
    expect(body).toEqual({ body: "Hi there", mentions: [] });
    expect(screen.getByLabelText("Message")).toHaveValue("");
  });

  it("says when nobody has spoken yet", async () => {
    mount();
    await openChat(userEvent.setup());
    expect(await screen.findByText("No messages yet")).toBeInTheDocument();
  });

  it("loads earlier messages above the ones shown", async () => {
    const seen = [];
    mount({
      handlers: [
        route.get(`${HUB}/chat/`, ({ request }) => {
          const before = new URL(request.url).searchParams.get("before");
          seen.push(before);
          return before ? json({ results: [apiHubMessage({ id: "m-0", body: "An older message" })], has_more: false }) : json({ results: [apiHubMessage({ id: "m-5" })], has_more: true });
        }),
      ],
    });
    const user = userEvent.setup();
    await openChat(user);
    await user.click(await screen.findByRole("button", { name: "Load earlier messages" }));
    expect(await screen.findByText("An older message")).toBeInTheDocument();
    expect(seen).toContain("m-5");
    expect(screen.queryByRole("button", { name: "Load earlier messages" })).not.toBeInTheDocument();
  });

  it("shows a message the instant it arrives and does not count it as unread", async () => {
    mount({ chat: [apiHubMessage()] });
    const user = userEvent.setup();
    await openChat(user);
    await screen.findByText("Hello everyone");
    await serverSends({ event: "chat.message", data: { community_id: "com-1", message: apiHubMessage({ id: "m-9", body: "Just now" }) } });
    expect(await screen.findByText("Just now")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Chat" })).toBeInTheDocument(); // no badge
  });

  it("counts a message that arrives while the feed is open, and clears the count on opening the chat", async () => {
    mount({ me: apiMe({ unread_chat: 2 }), chat: [apiHubMessage()] });
    const user = userEvent.setup();
    const tab = await screen.findByRole("tab", { name: /Chat/ });
    expect(tab).toHaveTextContent("2");
    await serverSends({ event: "chat.message", data: { community_id: "com-1", message: apiHubMessage({ id: "m-9" }) } });
    await waitFor(() => expect(screen.getByRole("tab", { name: /Chat/ })).toHaveTextContent("3"));
    await user.click(tab);
    await waitFor(() => expect(screen.getByRole("tab", { name: "Chat" })).toBeInTheDocument());
  });

  it("ignores a message that belongs to another community", async () => {
    mount({ me: apiMe({ unread_chat: 0 }), chat: [apiHubMessage()] });
    await screen.findByRole("tab", { name: /Chat/ });
    await serverSends({ event: "chat.message", data: { community_id: "com-other", message: apiHubMessage({ id: "m-9" }) } });
    expect(screen.getByRole("tab", { name: "Chat" })).toBeInTheDocument();
  });

  it("removes a message when the team removes it", async () => {
    mount({ chat: [apiHubMessage()] });
    await openChat(userEvent.setup());
    await screen.findByText("Hello everyone");
    await serverSends({ event: "chat.removed", data: { community_id: "com-1", message_id: "m-1" } });
    await waitFor(() => expect(screen.queryByText("Hello everyone")).not.toBeInTheDocument());
  });

  it("reports a message, and replies to one with the reply shown", async () => {
    const calls = [];
    mount({
      chat: [apiHubMessage()],
      handlers: [
        route.post(`${HUB}/reports/`, async ({ request }) => (calls.push(await request.json()), json({ id: "flag-1", status: "open" }, 201))),
        route.post(`${HUB}/chat/`, async ({ request }) => (calls.push(await request.json()), json(apiHubMessage({ id: "m-2", body: "Answer", reply_to: { id: "m-1", sender_name: "Carol Shah", body: "Hello everyone" } }), 201))),
      ],
    });
    const user = userEvent.setup();
    await openChat(user);
    await screen.findByText("Hello everyone");
    await user.click(screen.getByRole("button", { name: "Message actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Reply" }));
    expect(screen.getByText(/Replying to/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("Message"), "Answer{Enter}");
    expect(await screen.findByText(/Carol Shah: Hello everyone/)).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "Message actions" })[0]);
    await user.click(screen.getByRole("menuitem", { name: "Report" }));
    const drawer = await screen.findByRole("dialog", { name: /Report this message/ });
    await user.type(within(drawer).getByLabelText("What is wrong?"), "Abusive");
    await user.click(within(drawer).getByRole("button", { name: "Send report" }));
    await waitFor(() => expect(calls).toContainEqual({ target_type: "message", target_id: "m-1", reason: "Abusive" }));
    expect(calls[0]).toEqual({ body: "Answer", mentions: [], reply_to: "m-1" });
  });

  it("shows the reason instead of a text box when the member may not chat", async () => {
    mount({ me: apiMe({ read_only: true }), chat: [apiHubMessage()] });
    await openChat(userEvent.setup());
    await screen.findByText("Hello everyone");
    expect(screen.queryByLabelText("Message")).not.toBeInTheDocument();
    expect(screen.getAllByText("This community is archived, so it is read-only.").length).toBeGreaterThan(0);
  });

  it("catches up by looking again while the socket is down", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let calls = 0;
    mount({
      handlers: [route.get(`${HUB}/chat/`, () => (calls++ < 1 ? json({ results: [apiHubMessage()], has_more: false }) : json({ results: [apiHubMessage(), apiHubMessage({ id: "m-3", body: "Arrived by polling" })], has_more: false })))],
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await openChat(user);
    await screen.findByText("Hello everyone");
    await act(async () => {
      vi.advanceTimersByTime(20500);
    });
    expect(await screen.findByText("Arrived by polling")).toBeInTheDocument();
  });
});

describe("CommunityHubPage: members", () => {
  const openMembers = async (user) => user.click(await screen.findByRole("tab", { name: "Members" }));

  it("lists members and opens a profile without contact details", async () => {
    mount({ handlers: [route.get(`${HUB}/members/u-bob/`, () => json(apiProfile()))] });
    const user = userEvent.setup();
    await openMembers(user);
    expect(await screen.findByText("Backend engineer")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "View Bob Ahmed" }));
    const drawer = await screen.findByRole("dialog", { name: /Bob Ahmed/ });
    expect(await within(drawer).findByText("I like distributed systems.")).toBeInTheDocument();
    expect(within(drawer).getByText("Python")).toBeInTheDocument();
    expect(within(drawer).getByText("2 posts, 5 comments")).toBeInTheDocument();
    expect(drawer.textContent).not.toMatch(/@|phone/i);
  });

  it("lets a member hide from the list, and remembers it on the way back to the tab", async () => {
    const sent = [];
    let lists = 0;
    mount({
      handlers: [
        route.patch(`${HUB}/me/`, async ({ request }) => (sent.push(await request.json()), json(apiMe({ show_in_directory: false })))),
        route.get(`${HUB}/members/`, () => (lists += 1, paged([apiDirectoryRow()]))),
      ],
    });
    const user = userEvent.setup();
    await openMembers(user);
    const show = await screen.findByRole("switch", { name: "Show me in the member list" });
    expect(show).toBeChecked();
    await screen.findByText("Bob Ahmed");
    await user.click(show);
    await waitFor(() => expect(show).not.toBeChecked());
    expect(sent).toEqual([{ show_in_directory: false }]);
    expect(toasts()).toContain("You are hidden from the member list");
    await waitFor(() => expect(lists).toBe(2));
    await user.click(screen.getByRole("tab", { name: "Chat" }));
    await openMembers(user);
    expect(await screen.findByRole("switch", { name: "Show me in the member list" })).not.toBeChecked();
  });

  it("leaves the switch as it was when the server refuses", async () => {
    mount({ handlers: [route.patch(`${HUB}/me/`, () => detail(500, "Broken", "error"))] });
    const user = userEvent.setup();
    await openMembers(user);
    const show = await screen.findByRole("switch", { name: "Show me in the member list" });
    await user.click(show);
    await waitFor(() => expect(useToastStore.getState().toasts.at(-1)?.type).toBe("error"));
    expect(show).toBeChecked();
  });

  it("has no such switch for the community team", async () => {
    mount({ me: apiTeamMe(), url: "/company/community/com-1/hub" });
    const user = userEvent.setup();
    await openMembers(user);
    await screen.findByText("Bob Ahmed");
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("starts a private conversation from a profile and goes to it", async () => {
    let body;
    mount({
      handlers: [
        route.get(`${HUB}/members/u-bob/`, () => json(apiProfile())),
        route.post("/candidate/community-dms/", async ({ request }) => ((body = await request.json()), json({ thread_id: "t-5", message: {} }, 201))),
      ],
    });
    const user = userEvent.setup();
    await openMembers(user);
    await user.click(await screen.findByRole("button", { name: "View Bob Ahmed" }));
    const drawer = await screen.findByRole("dialog", { name: /Bob Ahmed/ });
    const send = await within(drawer).findByRole("button", { name: /Send message/ });
    expect(send).toBeDisabled();
    await user.type(within(drawer).getByPlaceholderText("Say hello"), "Hi Bob");
    await user.click(send);
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/candidate/community-messages?thread=t-5"));
    expect(body).toEqual({ user_id: "u-bob", body: "Hi Bob" });
  });

  it("blocks a person from their profile", async () => {
    let body;
    mount({
      handlers: [
        route.get(`${HUB}/members/u-bob/`, () => json(apiProfile())),
        route.post("/candidate/community-blocks/", async ({ request }) => ((body = await request.json()), json({ id: "u-bob", full_name: "Bob Ahmed" }, 201))),
      ],
    });
    const user = userEvent.setup();
    await openMembers(user);
    await user.click(await screen.findByRole("button", { name: "View Bob Ahmed" }));
    const drawer = await screen.findByRole("dialog", { name: /Bob Ahmed/ });
    await user.click(await within(drawer).findByRole("button", { name: /Block this person/ }));
    expect(await within(drawer).findByText("You blocked this person.")).toBeInTheDocument();
    expect(body).toEqual({ user_id: "u-bob" });
    expect(within(drawer).getByRole("button", { name: /Unblock this person/ })).toBeInTheDocument();
  });

  it("explains a person who is not listed", async () => {
    mount({ handlers: [route.get(`${HUB}/members/u-bob/`, () => detail(404, "Not found.", "not_found"))] });
    const user = userEvent.setup();
    await openMembers(user);
    await user.click(await screen.findByRole("button", { name: "View Bob Ahmed" }));
    expect(await screen.findByText("This person is not listed in the community.")).toBeInTheDocument();
  });

  it("opens a profile from a name in the feed", async () => {
    mount({ posts: [apiHubPost()], handlers: [route.get(`${HUB}/members/u-bob/`, () => json(apiProfile()))] });
    await screen.findByText("Anyone going to the career fair?");
    await userEvent.setup().click(screen.getByRole("button", { name: "Bob Ahmed" }));
    expect(await screen.findByRole("dialog", { name: /Bob Ahmed/ })).toBeInTheDocument();
  });
});

describe("CommunityHubPage: the community team", () => {
  const teamUrl = "/company/community/com-1/hub";
  const team = (extra = {}) => ({ me: apiTeamMe(), url: teamUrl, ...extra });

  it("shows the team the reports tab, the official kinds and a way back to the company's communities", async () => {
    mount(team());
    const form = await screen.findByRole("form", { name: "Write a post" });
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Feed", "Chat", "Members", "Reports"]);
    const kinds = within(within(form).getByRole("group", { name: "Kind of post" })).getAllByRole("button").map((b) => b.textContent);
    expect(kinds).toEqual(expect.arrayContaining(["Announcement", "Event", "Internship", "Role"]));
    expect(screen.getByRole("link", { name: /all communities/i })).toHaveAttribute("href", expect.stringMatching(/community/));
    expect(screen.queryByRole("link", { name: /private messages/i })).not.toBeInTheDocument();
  });

  it("posts an official announcement and tells every member when asked", async () => {
    let body;
    mount(team({ handlers: [route.post(`${HUB}/posts/`, async ({ request }) => ((body = await request.json()), json(apiHubPost({ kind: "announcement", official: true }), 201)))] }));
    const user = userEvent.setup();
    const form = await screen.findByRole("form", { name: "Write a post" });
    await user.click(within(form).getByRole("button", { name: "Announcement" }));
    await user.type(within(form).getByLabelText("Title"), "Fair on Friday");
    await user.type(within(form).getByLabelText("Text"), "Booth 4");
    await user.type(within(form).getByLabelText("How to apply (link)"), "https://a.example");
    await user.click(within(form).getByLabelText(/Tell every member/));
    await user.click(within(form).getByRole("button", { name: "Post" }));
    await waitFor(() => expect(body).toMatchObject({ kind: "announcement", title: "Fair on Friday", body: "Booth 4", apply_url: "https://a.example", notify_members: true }));
    expect(toasts()).toContain("Posted for the community");
  });

  it("removes a post with a reason, and pins another", async () => {
    const calls = [];
    mount(
      team({
        posts: [apiHubPost({ permissions: moderator })],
        handlers: [
          route.post(`${HUB}/posts/post-1/remove/`, async ({ request }) => (calls.push(["remove", await request.json()]), noContent())),
          route.post(`${HUB}/posts/post-1/pin/`, async ({ request }) => (calls.push(["pin", await request.json()]), json(apiHubPost({ is_pinned: true, permissions: moderator })))),
        ],
      }),
    );
    const user = userEvent.setup();
    await screen.findByText("Anyone going to the career fair?");
    await user.click(screen.getByRole("button", { name: "Post actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Pin to the top" }));
    expect(await screen.findByText("Pinned")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Post actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Remove (moderator)" }));
    const drawer = await screen.findByRole("dialog", { name: /Remove this post/ });
    await user.type(within(drawer).getByLabelText("Reason"), "Off topic");
    await user.click(within(drawer).getByRole("button", { name: "Remove post" }));
    await waitFor(() => expect(calls).toEqual([["pin", { pinned: true }], ["remove", { reason: "Off topic" }]]));
    await waitFor(() => expect(screen.queryByText("Anyone going to the career fair?")).not.toBeInTheDocument());
  });

  it("keeps a failed removal inside the drawer, in the server's words", async () => {
    mount(team({ posts: [apiHubPost({ permissions: moderator })], handlers: [route.post(`${HUB}/posts/post-1/remove/`, () => detail(400, "That post is already removed.", "invalid"))] }));
    const user = userEvent.setup();
    await screen.findByText("Anyone going to the career fair?");
    await user.click(screen.getByRole("button", { name: "Post actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Remove (moderator)" }));
    const drawer = await screen.findByRole("dialog", { name: /Remove this post/ });
    await user.type(within(drawer).getByLabelText("Reason"), "Spam");
    await user.click(within(drawer).getByRole("button", { name: "Remove post" }));
    expect(await within(drawer).findByText("That post is already removed.")).toBeInTheDocument();
  });

  it("restricts a member for a number of days from their profile", async () => {
    let body;
    mount(
      team({
        handlers: [
          route.get(`${HUB}/members/u-bob/`, () => json(apiProfile())),
          route.post(`${HUB}/members/u-bob/restrict/`, async ({ request }) => ((body = await request.json()), json(apiProfile({ restriction: { active: true, reason: "Spam", until: "2026-12-31T00:00:00Z" } })))),
        ],
      }),
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole("tab", { name: "Members" }));
    await user.click(await screen.findByRole("button", { name: "View Bob Ahmed" }));
    const profile = await screen.findByRole("dialog", { name: /Bob Ahmed/ });
    expect(within(profile).queryByRole("button", { name: /Send message/ })).not.toBeInTheDocument(); // the team does not write private messages
    await user.click(await within(profile).findByRole("button", { name: /Restrict this member/ }));
    const drawer = await screen.findByRole("dialog", { name: /Restrict this member/ });
    await user.type(within(drawer).getByLabelText("Reason"), "Spam");
    await choose(user, within(drawer).getByLabelText("For how long"), "30");
    await user.click(within(drawer).getByRole("button", { name: "Restrict" }));
    await waitFor(() => expect(body).toEqual({ reason: "Spam", days: 30 }));
    expect(await within(profile).findByText("Restricted")).toBeInTheDocument();
    expect(within(profile).getByRole("button", { name: "Lift the restriction" })).toBeInTheDocument();
  });

  it("lists what members reported and settles one by removing the content", async () => {
    let removed;
    let calls = 0;
    mount(
      team({
        url: `${teamUrl}?tab=reports`,
        handlers: [
          route.get(`${HUB}/reports/`, () => (calls++ ? paged([]) : paged([apiReport(), apiReport({ id: "flag-2", target_type: "message", target_id: "m-1", reason: "Rude", preview: { exists: false, text: "", author: "", removed: false } })]))),
          route.post(`${HUB}/posts/post-1/remove/`, async ({ request }) => ((removed = await request.json()), noContent())),
        ],
      }),
    );
    const user = userEvent.setup();
    const list = await screen.findByRole("list", { name: "Reports" });
    expect(within(list).getByText(/Buy followers now/)).toBeInTheDocument();
    expect(within(list).getByText("Reported because: Spam")).toBeInTheDocument();
    expect(within(list).getByText("This content no longer exists.")).toBeInTheDocument();
    expect(list.textContent).not.toMatch(/reporter/i);
    await user.click(within(list).getByRole("button", { name: "Remove this post" }));
    const drawer = await screen.findByRole("dialog", { name: /Remove this post/ });
    await user.type(within(drawer).getByLabelText("Reason"), "Spam links");
    await user.click(within(drawer).getByRole("button", { name: "Remove post" }));
    await waitFor(() => expect(removed).toEqual({ reason: "Spam links" }));
    expect(await screen.findByText("No open reports")).toBeInTheDocument();
  });

  it("does not show the reports tab to a member who asks for it in the address", async () => {
    mount({ url: "/candidate/communities/com-1?tab=reports" });
    await screen.findByRole("form", { name: "Write a post" });
    expect(screen.queryByRole("list", { name: "Reports" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Feed", selected: true })).toBeInTheDocument();
  });

  it("reloads who I am when the server says my membership ended", async () => {
    let asked = 0;
    mount({ handlers: [route.get(`${HUB}/me/`, () => (asked++ ? detail(404, "Not found.", "not_found") : json(apiMe())))] });
    await screen.findByRole("form", { name: "Write a post" });
    await serverSends({ event: "membership.revoked", data: { community_id: "com-1" } });
    expect(await screen.findByText("This community is not open to you")).toBeInTheDocument();
  });
});
