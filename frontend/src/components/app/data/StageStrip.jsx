const BAR = { done: "bg-ink", current: "bg-brand", waiting: "bg-[#DDD9D5]", skipped: "bg-[#DDD9D5]" };
const WORD = { done: "Done", current: "Now", waiting: "Next", skipped: "Skipped" };

/** Where someone stands in a hiring process. stages: [{ key, label, state: done | current | waiting | skipped }]. `small` draws only the bars.
    A stage may bring its result: `value` (a score, drawn large), `note` (words instead of the state) and `href` (where the evidence is). */
export function StageStrip({ stages, label = "Application stages", small = false, className = "" }) {
  const at = stages.findIndex((s) => s.state === "current");
  if (small) {
    return (
      <span role="img" aria-label={at < 0 ? "Decided" : `Stage ${at + 1} of ${stages.length}`} className={`flex gap-1 ${className}`}>
        {stages.map((s) => <span key={s.key} className={`h-1 flex-1 rounded-full ${BAR[s.state]}`} />)}
      </span>
    );
  }
  return (
    <ol aria-label={label} className={`grid gap-x-2 gap-y-3 sm:auto-cols-fr sm:grid-flow-col ${className}`}>
      {stages.map((s) => (
        <li key={s.key} aria-current={s.state === "current" ? "step" : undefined} className="flex items-center gap-3 sm:block">
          <span aria-hidden="true" className={`h-8 w-1 shrink-0 rounded-full sm:block sm:h-1 sm:w-auto ${BAR[s.state]}`} />
          <span className="min-w-0 sm:mt-3 sm:block">
            <span className={`block text-[14px] leading-5 ${s.state === "current" ? "font-semibold text-ink" : s.state === "done" ? "font-medium text-ink" : "text-stone-500"}`}>{s.href ? <a href={s.href} className="underline decoration-[#C9C4BE] underline-offset-4 hover:decoration-ink">{s.label}</a> : s.label}</span>
            {s.value != null && <span className="mr-2 text-[20px] font-semibold leading-7 tabular-nums text-ink">{s.value}</span>}
            <span className={`text-[13px] leading-5 text-stone-500 ${s.value == null ? "block" : ""}`}>{s.note ?? WORD[s.state]}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
