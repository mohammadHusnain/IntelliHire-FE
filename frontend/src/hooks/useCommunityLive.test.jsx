import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { server } from "@/test/server";
import { json, route } from "@/test/fixtures";
import { FakeSocket, installFakeSocket, readySocket } from "@/test/hubFixtures";
import { setTokens } from "@/api/tokenStorage";
import { useCommunityLive } from "./useCommunityLive";

beforeEach(() => {
  setTokens({ access: "access-1", refresh: "refresh-1" });
  installFakeSocket();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useCommunityLive", () => {
  it("signs in with the access token in the first frame, never in the address", () => {
    renderHook(() => useCommunityLive(() => {}));
    const socket = FakeSocket.instances[0];
    expect(socket.url).toMatch(/\/ws\/communities\/live\/$/);
    expect(socket.url).not.toMatch(/access-1|token/);
    socket.open();
    expect(socket.sent).toEqual([{ type: "auth", token: "access-1" }]);
  });

  it("is live once the server says ready, and hands each event on", () => {
    const events = [];
    const { result } = renderHook(() => useCommunityLive((e) => events.push(e)));
    expect(result.current.state).toBe("connecting");
    let socket;
    act(() => {
      socket = readySocket();
    });
    expect(result.current.state).toBe("live");
    act(() => socket.receive({ event: "chat.message", data: { message: { id: "m1" } } }));
    act(() => socket.receive({ event: "pong", data: {} }));
    expect(events).toEqual([{ event: "chat.message", data: { message: { id: "m1" } } }]);
  });

  it("goes offline when the socket drops and reconnects after a pause", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useCommunityLive(() => {}));
    act(() => {
      readySocket();
    });
    act(() => FakeSocket.instances[0].drop());
    expect(result.current.state).toBe("offline");
    expect(FakeSocket.instances).toHaveLength(1);
    act(() => vi.advanceTimersByTime(1100));
    expect(FakeSocket.instances).toHaveLength(2);
    act(() => FakeSocket.instances[1].drop());
    act(() => vi.advanceTimersByTime(1100));
    expect(FakeSocket.instances).toHaveLength(2); // the pause doubled
    act(() => vi.advanceTimersByTime(1000));
    expect(FakeSocket.instances).toHaveLength(3);
  });

  it("renews an expired access token with an ordinary request when the server refuses it", async () => {
    let asked = 0;
    server.use(route.get("/auth/me/", () => (asked++, json({ id: "u" }))));
    renderHook(() => useCommunityLive(() => {}));
    const socket = FakeSocket.instances[0];
    socket.open();
    await act(async () => socket.receive({ event: "error", data: { code: "invalid_token", message: "x" } }));
    expect(asked).toBe(1);
  });

  it("stops and closes the socket when the page goes away", () => {
    vi.useFakeTimers();
    const { unmount } = renderHook(() => useCommunityLive(() => {}));
    const socket = FakeSocket.instances[0];
    unmount();
    expect(socket.readyState).toBe(3);
    act(() => vi.advanceTimersByTime(60000));
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it("opens nothing while disabled", () => {
    renderHook(() => useCommunityLive(() => {}, { enabled: false }));
    expect(FakeSocket.instances).toHaveLength(0);
  });

  it("can ask the server to re-read my communities", () => {
    const { result } = renderHook(() => useCommunityLive(() => {}));
    const socket = FakeSocket.instances[0];
    socket.open();
    socket.sent.length = 0;
    act(() => result.current.refresh());
    expect(socket.sent).toEqual([{ type: "refresh" }]);
  });
});
