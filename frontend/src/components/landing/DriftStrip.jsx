import { useState } from "react";
import useInView from "@/hooks/useInView";
import PauseButton from "./PauseButton";

/**
 * One slow line of things sliding by. It rests while pointed at, focused, off screen or paused.
 * `render(item, copy)` draws one; `copy` is true in the second set, which only closes the loop and must stay out of tab order.
 */
export default function DriftStrip({ label, what, seconds, items, render, className = "" }) {
  const [paused, setPaused] = useState(false);
  const [ref, inView] = useInView({ threshold: 0, once: false });

  return (
    <div ref={ref} className={`lp-container grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-4 lg:grid-cols-[14rem_minmax(0,1fr)_auto] lg:gap-x-12 ${className}`}>
      <p className="text-[15px] leading-[1.4] text-ink">{label}</p>
      <div
        className="lp-drift order-last col-span-2 min-w-0 lg:order-none lg:col-span-1"
        data-run={inView && !paused}
        style={{ "--time": `${seconds}s` }}
        onBlur={(e) => { e.currentTarget.scrollLeft = 0; }}
      >
        {[false, true].map((copy) => (
          <ul key={String(copy)} aria-hidden={copy || undefined}>
            {items.map((item) => (
              <li key={item.key}>{render(item, copy)}</li>
            ))}
          </ul>
        ))}
      </div>
      <PauseButton paused={paused} onToggle={() => setPaused((v) => !v)} what={what} />
    </div>
  );
}
