const percent = (value, max) => Math.max(0, Math.min(100, (Number(value) / max) * 100 || 0));

export function ScoreRing({ score, size = 120, stroke = 9, color, label = "/100" }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const tone = color || (score >= 70 ? "#059669" : score >= 55 ? "#D97706" : "#DC2626");
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EEEDEB" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - percent(score, 100) / 100)} />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-semibold leading-none tracking-[-0.015em] text-ink" style={{ fontSize: Math.max(12, size * 0.28) }}>{Math.round(score)}</span>
        {label && <span className="mt-1 text-[12px] text-stone-500">{label}</span>}
      </span>
    </span>
  );
}

export function ProgressBar({ value, className = "", tone = "bg-ink" }) {
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-[#EEEDEB] ${className}`}>
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${percent(value, 100)}%` }} />
    </div>
  );
}

/** A score as a place on a line, like the ruler in the landing page's report. An overall score runs to 100, one skill to 10. */
export function ScoreRuler({ value, max = 100, dark = false, className = "" }) {
  const at = percent(value, max);
  const line = dark ? "bg-white/30" : "bg-[#C9C4BE]";
  return (
    <div aria-hidden="true" className={`relative h-3 ${className}`}>
      <span className={`absolute inset-x-0 top-1/2 h-px ${line}`} />
      {[0, 25, 50, 75, 100].map((t) => <span key={t} className={`absolute top-1/2 h-1.5 w-px -translate-y-1/2 ${line}`} style={{ left: `${t}%` }} />)}
      {value != null && (
        <>
          <span className={`absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full ${dark ? "bg-white" : "bg-ink"}`} style={{ width: `${at}%` }} />
          <span className={`absolute top-0 h-3 w-3 -translate-x-1/2 rounded-full border-2 bg-brand ${dark ? "border-ink" : "border-white"}`} style={{ left: `${at}%` }} />
        </>
      )}
    </div>
  );
}

/** One skill of a report: its name, its score, the ruler, and why. `change` is the points moved since last time. */
export function ScoreRow({ label, value, max = 100, text, detail, change, note }) {
  const moved = change ? Math.round(change * 10) / 10 : 0;
  return (
    <li>
      <div className="flex items-baseline justify-between gap-4 text-[14px] leading-5">
        <span className="min-w-0 font-medium text-ink [overflow-wrap:anywhere]">{label}</span>
        <span className="flex shrink-0 items-baseline gap-3 tabular-nums text-stone-500">
          {detail && <span className="text-[13px]">{detail}</span>}
          {moved !== 0 && <span className={`text-[13px] font-medium ${moved > 0 ? "text-emerald-700" : "text-red-700"}`}>{moved > 0 ? "+" : ""}{moved}</span>}
          <span className="font-medium text-ink">{text}</span>
        </span>
      </div>
      <ScoreRuler value={value} max={max} className="mt-2" />
      {note && <p className="mt-2 text-[13px] leading-5 text-stone-500">{note}</p>}
    </li>
  );
}

/** A score at the end of a row: a short ruler, then the number. */
export function ScoreMark({ value, text }) {
  return (
    <span className="flex items-center gap-3">
      <ScoreRuler value={value} className="w-20" />
      <span className="min-w-[44px] text-right text-[16px] font-semibold tabular-nums text-ink">{text ?? Math.round(value)}</span>
    </span>
  );
}
