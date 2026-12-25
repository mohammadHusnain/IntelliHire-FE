import { useEffect, useRef, useState } from "react";
import { openCommunitySocket } from "@/api/communitySocket";
import { api } from "@/api/client";

const RETRY_MIN = 1000;
const RETRY_MAX = 30000;

/**
 * Keeps one community WebSocket open while `enabled`, reconnecting with a growing pause, and hands every event to
 * `onEvent({event, data})`. `state` is "connecting", "live" or "offline" so a page can poll while it is not live.
 * A refused token (the 15 minute access token ran out) is renewed through an ordinary request, then the socket reconnects.
 */
export function useCommunityLive(onEvent, { enabled = true } = {}) {
  const [state, setState] = useState("connecting");
  const handler = useRef(onEvent);
  const socket = useRef(null);

  useEffect(() => {
    handler.current = onEvent;
  });

  useEffect(() => {
    if (!enabled || typeof WebSocket === "undefined") return undefined;
    let stopped = false;
    let timer = null;
    let wait = RETRY_MIN;

    const connect = () => {
      if (stopped) return;
      setState("connecting");
      socket.current = openCommunitySocket({
        onReady: () => {
          wait = RETRY_MIN;
          setState("live");
        },
        onEvent: (message) => handler.current?.(message),
        onError: async (problem) => {
          if (problem?.code === "invalid_token") await api.get("/auth/me/").catch(() => {});
        },
        onClose: () => {
          if (stopped) return;
          setState("offline");
          timer = setTimeout(connect, wait);
          wait = Math.min(wait * 2, RETRY_MAX);
        },
      });
    };

    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      socket.current?.close();
      socket.current = null;
    };
  }, [enabled]);

  return { state, refresh: () => socket.current?.refresh() };
}
