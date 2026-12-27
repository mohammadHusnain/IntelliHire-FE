import { ScoreRuler } from "./Score";

/** The result of an interview or a test: the one black thing on the page. Without a value it says why there is none. */
export function ScoreTile({ label, value, empty = "Not scored", note, children, className = "" }) {
  const scored = value != null;
  return (
    <section className={`on-dark flex flex-col rounded-2xl bg-ink p-6 text-white ${className}`}>
      <p className="text-[14px] text-white/70">{label}</p>
      {scored ? (
        <p className="mt-2 flex items-baseline gap-2">
          <span className="text-[72px] font-semibold leading-[72px] tracking-[-0.03em] tabular-nums">{Math.round(value)}</span>
          <span className="text-[14px] text-white/70">of 100</span>
        </p>
      ) : (
        <p className="mt-2 text-[28px] font-semibold leading-9 tracking-[-0.015em]">{empty}</p>
      )}
      <ScoreRuler value={value} dark className="mt-6" />
      <div aria-hidden="true" className="mt-1 flex justify-between text-[12px] tabular-nums text-white/60"><span>0</span><span>100</span></div>
      {note && <p className="mt-5 text-[14px] leading-6 text-white/80">{note}</p>}
      {children && <div className="mt-auto pt-6">{children}</div>}
    </section>
  );
}
