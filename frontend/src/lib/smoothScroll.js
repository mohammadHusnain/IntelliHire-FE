import { isScrollLocked } from "./scrollLock";

const matches = (query) => Boolean(window.matchMedia?.(query).matches);
const easeInOut = (t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);

let lenis = null;

/**
 * Eases mouse-wheel scrolling on the page. Returns the undo.
 * Touch screens and reduced motion keep the browser's own scrolling, and never download it.
 */
export function startSmoothScroll() {
  if (!matches("(pointer: fine)") || matches("(prefers-reduced-motion: reduce)")) return () => {};
  let stopped = false;
  import("lenis")
    .then(({ default: Lenis }) => {
      if (stopped) return;
      // While a dialog or menu locks the page, its own scroll area gets the wheel.
      lenis = new Lenis({ autoRaf: true, virtualScroll: () => !isScrollLocked() });
    })
    .catch(() => {}); // Without it the page simply scrolls the normal way.
  return () => {
    stopped = true;
    lenis?.destroy();
    lenis = null;
  };
}

/** Scrolls the page to `top`, through the smooth scroller when it runs. */
export function scrollPageTo(top, behavior = "smooth") {
  if (lenis && behavior === "smooth") lenis.scrollTo(top, { duration: 1.2, easing: easeInOut });
  else window.scrollTo({ top, behavior });
}
