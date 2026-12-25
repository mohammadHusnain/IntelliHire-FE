import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { server } from "@/test/server";
import { detail, json, paged, route } from "@/test/fixtures";
import { FakeSocket, apiDirectMessage, apiPerson, apiThread, installFakeSocket, readySocket } from "@/test/hubFixtures";
import { setTokens } from "@/api/tokenStorage";
import { useAuthStore } from "@/store/authStore";
import { useToastStore } from "@/store/toastStore";
import CommunityMessagesPage from "./CommunityMessagesPage";

const DM = "/candidate/community-dms/";
const toasts = () => useToastStore.getState().toasts.map((t) => t.title);
const noContent = () => new Response(null, { status: 204 });
const bob = { id: "u-bob", full_name: "Bob Ahmed" };

/** The server speaks: waits for the page to have opened its socket, signs it in, then delivers `message`. */
const serverSends = async (message) => {
  await waitFor(() => expect(FakeSocket.instances.length).toBeGreaterThan(0));
  act(() => {
    readySocket().receive(message);
  });
};

function mount({ threads = [apiThread()], url = "/candidate/community-messages", handlers = [], messages } = {}) {
  setTokens({ access: "a", refresh: "r" });
  useAuthStore.setState({ isAuthenticated: true, isInitialized: true, user: { id: "u-me", role: "candidate", status: "active", name: "Me", email: "me@example.com" } });
  server.use(
    ...handlers,
    route.get(DM, () => paged(threads)),
    route.get(`${DM}t-1/messages/`, () => json(messages || { results: [apiDirectMessage()], has_more: false, other: apiPerson(), can_message: true })),
    route.post(`${DM}t-1/read/`, () => json({ read: 1 })),
    route.get("/candidate/community-blocks/", () => json([])),
  );
  return render(
    <MemoryRouter initialEntries={[url]}>
      <CommunityMessagesPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  installFakeSocket();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("CommunityMessagesPage", () => {
  it("lists conversations with the last message and the unread count", async () => {
    mount();
    const list = await screen.findByRole("complementary", { name: "Conversations" });
    expect(within(list).getByText("Bob Ahmed")).toBeInTheDocument();
    expect(within(list).getByText("See you at the fair")).toBeInTheDocument();
    expect(within(list).getByLabelText("1 unread")).toBeInTheDocument();
    expect(screen.getByText("Choose a conversation")).toBeInTheDocument();
  });

  it("points at a member's profile when there are no conversations", async () => {
    mount({ threads: [] });
    expect(await screen.findByText("No conversations yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Your communities" })).toHaveAttribute("href", "/candidate/communities");
  });

  it("opens a conversation, shows both sides and marks it read", async () => {
    let read = 0;
    mount({
      url: "/candidate/community-messages?thread=t-1",
      messages: { results: [apiDirectMessage(), apiDirectMessage({ id: "dm-2", sender_id: "u-me", body: "Yes, see you there" })], has_more: false, other: apiPerson(), can_message: true },
      handlers: [route.post(`${DM}t-1/read/`, () => (read++, json({ read: 1 })))],
    });
    const room = await screen.findByRole("region", { name: "Conversation" });
    expect(await within(room).findByText("Yes, see you there")).toBeInTheDocument();
    expect(within(room).getByText("See you at the fair")).toBeInTheDocument();
    await waitFor(() => expect(read).toBe(1));
  });

  it("opens a conversation when it is chosen from the list", async () => {
    mount();
    await userEvent.setup().click(await screen.findByRole("button", { name: /Bob Ahmed/ }));
    const room = await screen.findByRole("region", { name: "Conversation" });
    expect(await within(room).findByText("See you at the fair")).toBeInTheDocument();
  });

  it("sends a message with Enter and shows it at once", async () => {
    let body;
    mount({
      url: "/candidate/community-messages?thread=t-1",
      handlers: [route.post(`${DM}t-1/messages/`, async ({ request }) => ((body = await request.json()), json(apiDirectMessage({ id: "dm-9", sender_id: "u-me", body: body.body }), 201)))],
    });
    const user = userEvent.setup();
    await screen.findByText("See you at the fair", { selector: "p" });
    await user.type(screen.getByLabelText("Message"), "On my way{Enter}");
    expect(await screen.findByText("On my way")).toBeInTheDocument();
    expect(body).toEqual({ body: "On my way" });
    expect(screen.getByLabelText("Message")).toHaveValue("");
  });

  it("stops offering a text box when the server says the two can no longer talk", async () => {
    mount({
      url: "/candidate/community-messages?thread=t-1",
      handlers: [route.post(`${DM}t-1/messages/`, () => detail(403, "You can no longer message this person.", "blocked"))],
    });
    const user = userEvent.setup();
    await screen.findByText("See you at the fair", { selector: "p" });
    await user.type(screen.getByLabelText("Message"), "Hello?{Enter}");
    expect(await screen.findByText(/you cannot send more messages/i)).toBeInTheDocument();
    expect(screen.queryByLabelText("Message")).not.toBeInTheDocument();
  });

  it("still lets a person read a conversation they can no longer write in", async () => {
    mount({
      url: "/candidate/community-messages?thread=t-1",
      messages: { results: [apiDirectMessage()], has_more: false, other: apiPerson(), can_message: false },
    });
    expect(await screen.findByText(/you cannot send more messages/i)).toBeInTheDocument();
    expect(screen.getByText("See you at the fair", { selector: "p" })).toBeInTheDocument();
  });

  it("loads earlier messages above the ones shown", async () => {
    const seen = [];
    mount({
      url: "/candidate/community-messages?thread=t-1",
      handlers: [
        route.get(`${DM}t-1/messages/`, ({ request }) => {
          const before = new URL(request.url).searchParams.get("before");
          seen.push(before);
          return before
            ? json({ results: [apiDirectMessage({ id: "dm-0", body: "An older one" })], has_more: false, other: apiPerson(), can_message: true })
            : json({ results: [apiDirectMessage({ id: "dm-5" })], has_more: true, other: apiPerson(), can_message: true });
        }),
      ],
    });
    await userEvent.setup().click(await screen.findByRole("button", { name: "Load earlier messages" }));
    expect(await screen.findByText("An older one")).toBeInTheDocument();
    expect(seen).toContain("dm-5");
  });

  it("blocks the other person and says so, then unblocks", async () => {
    const calls = [];
    mount({
      url: "/candidate/community-messages?thread=t-1",
      handlers: [
        route.post("/candidate/community-blocks/", async ({ request }) => (calls.push(await request.json()), json(bob, 201))),
        route.delete("/candidate/community-blocks/u-bob/", () => (calls.push("unblock"), noContent())),
      ],
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Block/ }));
    await waitFor(() => expect(toasts()).toContain("Blocked"));
    expect(await screen.findByText(/you cannot send more messages/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Unblock/ }));
    await waitFor(() => expect(toasts()).toContain("Unblocked"));
    expect(calls).toEqual([{ user_id: "u-bob" }, "unblock"]);
    expect(await screen.findByLabelText("Message")).toBeInTheDocument();
  });

  it("shows a message that arrives over the socket in the open conversation", async () => {
    mount({ url: "/candidate/community-messages?thread=t-1" });
    await screen.findByText("See you at the fair", { selector: "p" });
    await serverSends({ event: "dm.message", data: { thread_id: "t-1", message: apiDirectMessage({ id: "dm-7", body: "Live hello" }) } });
    expect(await screen.findByText("Live hello")).toBeInTheDocument();
  });

  it("ignores a live message that belongs to another conversation", async () => {
    mount({ url: "/candidate/community-messages?thread=t-1" });
    await screen.findByText("See you at the fair", { selector: "p" });
    await serverSends({ event: "dm.message", data: { thread_id: "t-other", message: apiDirectMessage({ id: "dm-8", thread_id: "t-other", body: "Not for this room" }) } });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText("Not for this room")).not.toBeInTheDocument();
  });

  it("says when a conversation does not exist or belongs to someone else", async () => {
    mount({ url: "/candidate/community-messages?thread=t-1", handlers: [route.get(`${DM}t-1/messages/`, () => detail(404, "Not found.", "not_found"))] });
    expect(await screen.findByText("This conversation does not exist.")).toBeInTheDocument();
  });

  it("looks again every 20 seconds while the socket is down", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let calls = 0;
    mount({
      url: "/candidate/community-messages?thread=t-1",
      handlers: [
        route.get(`${DM}t-1/messages/`, () =>
          calls++ < 1
            ? json({ results: [apiDirectMessage()], has_more: false, other: apiPerson(), can_message: true })
            : json({ results: [apiDirectMessage(), apiDirectMessage({ id: "dm-3", body: "Found by polling" })], has_more: false, other: apiPerson(), can_message: true }),
        ),
      ],
    });
    await screen.findByText("See you at the fair", { selector: "p" });
    await act(async () => {
      vi.advanceTimersByTime(20500);
    });
    expect(await screen.findByText("Found by polling")).toBeInTheDocument();
    expect(FakeSocket.instances.length).toBeGreaterThan(0);
  });
});
