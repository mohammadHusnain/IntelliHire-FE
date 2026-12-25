// The community WebSocket (Module 12 `live/`): a one-way "something changed" push. Everything is written
// through the REST API; this only tells the page to look again.
//
// The access token travels in the first frame, never in the URL, so it cannot reach an access log.
import { getTokens } from "./tokenStorage";

/** Where the ASGI server listens. Same origin in production; the dev proxy forwards /ws. */
function socketUrl() {
  const base = import.meta.env.VITE_WS_URL;
  if (base) return base.replace(/\/$/, "") + "/ws/communities/live/";
  const scheme = window.location.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${window.location.host}/ws/communities/live/`;
}

/**
 * Opens the socket and signs in. Handlers: onReady({communities}), onEvent({event, data}), onError({code, message}), onClose().
 * Returns { send(object), refresh(), close() }.
 */
export function openCommunitySocket(handlers) {
  const socket = new WebSocket(socketUrl());
  let closed = false;
  let pinger = null;

  const send = (message) => {
    if (socket.readyState === 1) socket.send(JSON.stringify(message));
  };

  socket.onopen = () => {
    const tokens = getTokens();
    if (!tokens?.access) {
      handlers.onError?.({ code: "no_session", message: "Please log in again." });
      socket.close();
      return;
    }
    socket.send(JSON.stringify({ type: "auth", token: tokens.access }));
    pinger = setInterval(() => send({ type: "ping" }), 25000);
  };

  socket.onmessage = (event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }
    if (message.event === "ready") handlers.onReady?.(message.data || {});
    else if (message.event === "error") handlers.onError?.(message.data || {});
    else if (message.event && message.event !== "pong") handlers.onEvent?.(message);
  };

  socket.onclose = () => {
    if (pinger) clearInterval(pinger);
    if (!closed) handlers.onClose?.();
  };
  socket.onerror = () => {}; // a failed connection also closes; onclose handles it

  return {
    send,
    /** Ask the server to re-read which communities I belong to (after joining one). */
    refresh: () => send({ type: "refresh" }),
    close() {
      closed = true;
      if (pinger) clearInterval(pinger);
      socket.close();
    },
  };
}
