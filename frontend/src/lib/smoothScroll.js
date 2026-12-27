import { prefersStill } from "./liquid";

/** Scrolls the page to `top`. The browser does the moving, on its own thread, so it stays even while the page is busy. */
export function scrollPageTo(top, behavior = "smooth") {
  window.scrollTo({ top, behavior: prefersStill() ? "instant" : behavior });
}
