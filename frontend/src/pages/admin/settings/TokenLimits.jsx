import { AI_FEATURES, TOKEN_LIMIT, eventTypeLabel } from "@/lib/platformMap";

/** The longest answer each feature may write, as `{feature: tokens}`. A feature the server added later still gets a field. */
export default function TokenLimits({ value, problems, onChange }) {
  const known = AI_FEATURES.map(([feature]) => feature);
  const rows = [...AI_FEATURES, ...Object.keys(value).filter((feature) => !known.includes(feature)).map((feature) => [feature, eventTypeLabel(feature)])];
  return (
    <ul className="grid gap-x-10 gap-y-3 sm:grid-cols-2">
      {rows.map(([feature, label]) => {
        const id = `ai-tokens-${feature}`;
        const problem = problems[feature];
        return (
          <li key={feature}>
            <div className="flex items-center justify-between gap-4">
              <label htmlFor={id} className="text-[14px] leading-5 text-ink">{label}</label>
              <div className="w-28 shrink-0">
                <input
                  id={id} type="number" inputMode="numeric" min={TOKEN_LIMIT.min} max={TOKEN_LIMIT.max} step="1" placeholder="Default" value={value[feature] ?? ""}
                  aria-invalid={Boolean(problem)} aria-describedby={problem ? `${id}-problem` : undefined}
                  onChange={(e) => onChange({ ...value, [feature]: e.target.value })} className="field tabular-nums"
                />
              </div>
            </div>
            {problem && <p id={`${id}-problem`} role="alert" className="mt-1 text-[13px] leading-5 text-red-700">{problem}</p>}
          </li>
        );
      })}
    </ul>
  );
}
