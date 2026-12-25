import { useEffect, useState } from "react";
import useReducedMotion from "./useReducedMotion";

const START = { atTop: true, compact: false, hidden: false, dark: false };
const same = (a, b) => Object.keys(START).every((k) => a[k] === b[k]);

/**
 * What the floating header should look like at this scroll position:
 * `compact` once the hero is behind, `hidden` while scrolling down, `dark` over a section marked data-header="dark".
 */
export default function useHeaderState(headerRef, floating) {
  const [state, setState] = useState(START);
  const reduced = useReducedMotion();

  useEffect(() => {
    let frame = 0;
    let turn = window.scrollY; // where the scroll last changed direction
    let hidden = false;

    const read = () => {
      frame = 0;
      const y = window.scrollY;
      if (Math.abs(y - turn) > 8) {
        hidden = y > turn && y > 200;
        turn = y;
      }
      const line = (headerRef.current?.offsetHeight ?? 0) / 2;
      const next = {
        atTop: y < 8,
        compact: floating && y > window.innerHeight * 0.6,
        hidden: floating && !reduced && hidden && !headerRef.current?.querySelector(":focus-visible"),
        dark: floating && [...document.querySelectorAll('[data-header="dark"]')].some((el) => {
          const { top, bottom } = el.getBoundingClientRect();
          return top <= line && bottom > line;
        }),
      };
      setState((now) => (same(now, next) ? now : next));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };

    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [headerRef, floating, reduced]);

  return state;
}
