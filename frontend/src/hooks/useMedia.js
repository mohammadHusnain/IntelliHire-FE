import { useSyncExternalStore } from "react";

/** A screen with room to hold a section still while the reader scrolls, for a reader who does not mind movement. */
export const ROOM_TO_PIN = "(min-width: 1024px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)";

/** Whether a media query matches, kept up to date. False where the browser cannot say. */
export default function useMedia(query) {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia?.(query);
      media?.addEventListener("change", notify);
      return () => media?.removeEventListener("change", notify);
    },
    () => window.matchMedia?.(query).matches ?? false,
    () => false,
  );
}
