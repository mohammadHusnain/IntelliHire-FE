import { useState } from "react";
import { axisTicks, labelledPoints } from "./chartScale";

/** One line over time. points: [{ label, value, sub }]. The words are page text, so they keep their size on every screen. */
export function TrendChart({ points, height = 200, max = 100 }) {
  const [active, setActive] = useState(null);
  if (!points.length) return null;

  const last = points.length - 1;
  const ticks = axisTicks(points.map((p) => p.value), max);
  const low = ticks[0], high = ticks[ticks.length - 1];
  const x = (i) => (last === 0 ? 50 : (i / last) * 100);
  const y = (value) => (1 - (Math.min(value, high) - low) / (high - low)) * 100;
  const labelled = labelledPoints(points.length);
  const shown = active != null && points[active] ? active : null;
  const dots = points.map((_, i) => i).filter((i) => points.length <= 12 || i === 0 || i === last || i === shown);

  const nearest = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    setActive(Math.max(0, Math.min(last, Math.round(((e.clientX - box.left) / box.width) * last))));
  };
  const onKeyDown = (e) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    setActive((at) => Math.max(0, Math.min(last, (at ?? (move > 0 ? -1 : last + 1)) + move)));
  };

  return (
    <div className="text-[12px] leading-4 text-stone-500">
      <div className="relative ml-8 mr-2 mt-6" style={{ height }}>
        {ticks.map((t) => (
          <span key={t} aria-hidden="true" className="absolute inset-x-0 h-px bg-[var(--line)]" style={{ top: `${y(t)}%` }}>
            <span className="absolute -left-8 -top-2 w-6 text-right tabular-nums">{t}</span>
          </span>
        ))}
        <div
          role="group"
          aria-label={`Line chart, ${points.length} ${points.length === 1 ? "point" : "points"}. Use the left and right arrow keys to read them.`}
          tabIndex={0}
          className="absolute inset-0 touch-pan-y"
          onPointerMove={nearest}
          onPointerDown={nearest}
          onPointerLeave={() => setActive(null)}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
        >
          {shown != null && <span aria-hidden="true" className="absolute inset-y-0 w-px bg-[#C9C4BE]" style={{ left: `${x(shown)}%` }} />}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
            <polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")} fill="none" className="stroke-brand" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {dots.map((i) => (
            <span key={i} aria-hidden="true" className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand ${i === shown ? "h-4 w-4" : "h-3 w-3"}`} style={{ left: `${x(i)}%`, top: `${y(points[i].value)}%` }} />
          ))}
          {shown == null && [...new Set([0, last])].map((i) => (
            <span key={i} aria-hidden="true" className="absolute -translate-x-1/2 -translate-y-7 text-[13px] font-semibold tabular-nums text-ink" style={{ left: `${x(i)}%`, top: `${y(points[i].value)}%` }}>
              {points[i].value}
            </span>
          ))}
          {shown != null && (
            <div
              role="status"
              className={`pointer-events-none absolute z-10 -translate-y-[calc(100%+12px)] whitespace-nowrap rounded-xl bg-ink px-3 py-2 text-white ${x(shown) < 20 ? "" : x(shown) > 80 ? "-translate-x-full" : "-translate-x-1/2"}`}
              style={{ left: `${x(shown)}%`, top: `${y(points[shown].value)}%` }}
            >
              <span className="text-[14px] font-semibold tabular-nums">{points[shown].value}</span>
              <span className="ml-2 text-white/70">{points[shown].sub || points[shown].label}</span>
            </div>
          )}
        </div>
      </div>
      <div aria-hidden="true" className="relative ml-8 mr-2 mt-2 h-4">
        {labelled.map((i) => (
          <span
            key={i}
            className={`absolute whitespace-nowrap ${last === 0 ? "-translate-x-1/2" : i === 0 ? "" : i === last ? "-translate-x-full" : `-translate-x-1/2 ${labelled.length > 3 ? "hidden sm:inline" : ""}`}`}
            style={{ left: `${x(i)}%` }}
          >
            {points[i].label}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <tbody>{points.map((p, i) => <tr key={i}><th scope="row">{p.sub || p.label}</th><td>{p.value}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
