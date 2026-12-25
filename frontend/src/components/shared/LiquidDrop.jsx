import { useEffect, useRef } from "react";
import { runningDrop } from "@/lib/liquid";

/**
 * The orange dot of our name as a drop of ink. It runs, stretching, to wherever `place(box)` says: [x, y] in the element it lies in.
 * It moves when `at` changes; without a place it stays hidden.
 */
export default function LiquidDrop({ at, place, r = 6, className = "" }) {
  const svg = useRef(null);
  const path = useRef(null);
  const drop = useRef(null);
  const find = useRef(place);
  const settled = useRef(false);

  useEffect(() => { find.current = place; });

  useEffect(() => {
    drop.current = runningDrop(path.current, r);
    const box = svg.current.parentElement;
    const settle = () => {
      if (!svg.current) return; // the page was left: the observer reports that too
      const to = find.current(box);
      svg.current.style.opacity = to ? 1 : 0;
      if (to) drop.current.to(...to, true);
      settled.current = true;
    };
    // The observer reports once at the start too, when the page is laid out anyway: asking here would force that early.
    const size = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(settle);
    if (size) size.observe(box);
    else settle();
    return () => {
      settled.current = false;
      size?.disconnect();
      drop.current.stop();
    };
  }, [r]);

  useEffect(() => {
    if (!settled.current) return;
    const to = find.current(svg.current.parentElement);
    svg.current.style.opacity = to ? 1 : 0;
    if (to) drop.current.to(...to);
  }, [at, r]);

  return (
    <svg ref={svg} aria-hidden="true" style={{ opacity: 0 }} className={`liquid-drop ${className}`}>
      <path ref={path} fill="var(--orange)" />
    </svg>
  );
}
