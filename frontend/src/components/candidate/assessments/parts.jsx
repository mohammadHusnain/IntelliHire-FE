import { Loader2 } from "lucide-react";
import { Badge } from "@/components/app/primitives";
import { STATUS_LABEL, STATUS_TONE, formatScore, scoreTone } from "@/lib/assessments";

export const Busy = ({ label }) => (
  <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-stone-500" role="status">
    <Loader2 size={18} className="animate-spin text-brand" /> {label}
  </div>
);

export const Err = ({ message, onRetry }) => (
  <div role="alert" className="mt-3 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] text-red-800">
    <span className="flex-1">{message}</span>
    {onRetry && (
      <button type="button" onClick={onRetry} className="font-semibold underline">
        Retry
      </button>
    )}
  </div>
);

/** A row of pill buttons acting as a radio group. `options` are strings or {value, label, hint, disabled}. */
export function Choice({ options, value, onChange, label }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const option = typeof o === "object" ? o : { value: o, label: String(o) };
        const on = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            title={option.hint}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={`rounded-full border px-4 py-2 text-[13px] font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${on ? "border-ink bg-ink text-white" : "border-[var(--line)] bg-white text-stone-600 hover:border-stone-400"}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function Field({ label, hint, error, htmlFor, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="text-[13px] font-semibold text-ink">
        {label}
      </label>
      {hint && <p className="mb-2 text-[12px] text-stone-500">{hint}</p>}
      <div className={hint ? "" : "mt-2"}>{children}</div>
      {error && (
        <p role="alert" className="mt-1.5 text-[12px] text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

export const StatusBadge = ({ status }) => <Badge tone={STATUS_TONE[status] || "neutral"}>{STATUS_LABEL[status] || status}</Badge>;

export const ScoreBadge = ({ value }) => <Badge tone={scoreTone(value)}>{formatScore(value)}</Badge>;

/** A horizontal bar for one skill's percentage, with its fraction and (optionally) how it moved. */
export function SkillBar({ skill, correct, total, detail, percentage, change }) {
  const tone = percentage >= 75 ? "bg-emerald-500" : percentage >= 50 ? "bg-amber-500" : "bg-red-500";
  return (
    <li className="py-2.5">
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="min-w-0 truncate font-medium text-ink">{skill}</span>
        <span className="shrink-0 text-stone-500">
          {detail ?? `${correct}/${total}`} · <span className="font-semibold text-ink">{formatScore(percentage)}</span>
          {change != null && change !== 0 && (
            <span className={`ml-2 text-[12px] font-semibold ${change > 0 ? "text-emerald-600" : "text-red-600"}`}>{change > 0 ? "▲" : "▼"} {Math.abs(Math.round(change * 10) / 10)}</span>
          )}
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-stone-100" role="progressbar" aria-label={`${skill} score`} aria-valuenow={Math.round(percentage)} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(0, Math.min(100, percentage))}%` }} />
      </div>
    </li>
  );
}
