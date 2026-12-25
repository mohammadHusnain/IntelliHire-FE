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

  useEffect(() => { find.current = place; });

  useEffect(() => {
    drop.current = runningDrop(path.current, r);
    const box = svg.current.parentElement;
    const settle = () => {
      const to = find.current(box);
      if (to) drop.current.to(...to, true);
    };
    const size = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(settle);
    size?.observe(box);
    return () => {
      size?.disconnect();
      drop.current.stop();
    };
  }, [r]);

  useEffect(() => {
    const to = find.current(svg.current.parentElement);
    svg.current.style.opacity = to ? 1 : 0;
    if (to) drop.current.to(...to);
  }, [at, r]);

  return (
    <svg ref={svg} aria-hidden="true" className={`liquid-drop ${className}`}>
      <path ref={path} fill="var(--orange)" />
    </svg>
  );
}
