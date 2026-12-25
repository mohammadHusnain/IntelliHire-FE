// What every part of one community hub needs to know: which community, who I am in it, whether I may write,
// how to open a person's profile, and a small bus that carries live (WebSocket) events to whichever panel cares.
import { createContext, useContext, useEffect, useRef } from "react";

const HubContext = createContext(null);

export const HubProvider = HubContext.Provider;

export function useHub() {
  const value = useContext(HubContext);
  if (!value) throw new Error("useHub must be used inside a community hub");
  return value;
}

/** A tiny publish/subscribe: `publish(event)` reaches every handler registered with `useHubEvents`. */
export function createHubBus() {
  const handlers = new Set();
  return {
    subscribe(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    publish(event) {
      handlers.forEach((handler) => handler(event));
    },
  };
}

/** Calls `handler({event, data})` for every live event of this community (data is camelCased). */
export function useHubEvents(handler) {
  const { bus } = useHub();
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => bus.subscribe((message) => latest.current(message)), [bus]);
}
