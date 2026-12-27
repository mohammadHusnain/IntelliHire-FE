import { Card } from "./Card";

/** One group of a form: what it is about, then its fields. */
export function FormSection({ id, title, hint, children }) {
  return (
    <Card id={id} className="scroll-mt-24 p-5 sm:p-6">
      <h2 className="text-[16px] font-semibold leading-6 text-ink">{title}</h2>
      {hint && <p className="mt-0.5 text-[13px] leading-5 text-stone-500">{hint}</p>}
      <div className="mt-5 space-y-6">{children}</div>
    </Card>
  );
}

/** A field: its name, what to write, the control, and what is wrong with it. Without `htmlFor` the control names itself. */
export function FormField({ label, hint, error, htmlFor, aside, children }) {
  const Name = htmlFor ? "label" : "p";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <Name htmlFor={htmlFor} className="text-[13px] font-medium leading-5 text-ink">{label}</Name>
        {aside && <span className="shrink-0 text-[12px] tabular-nums text-stone-500">{aside}</span>}
      </div>
      {hint && <p className="text-[13px] leading-5 text-stone-500">{hint}</p>}
      <div className="mt-2">{children}</div>
      {error && <p role="alert" className="mt-2 text-[13px] text-red-700">{error}</p>}
    </div>
  );
}

/** Pick one of a few. `options` are words or { value, label, hint, disabled }. */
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
            className={`h-[var(--btn-h)] rounded-xl border px-4 text-[14px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${on ? "border-ink bg-ink text-white" : "border-[#D6D3D1] bg-white text-stone-600 hover:border-[#A8A29E] hover:text-ink"}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** A few usual numbers, and a box for any other. */
export function NumberChoice({ id, label, presets, value, onChange, onBlur, min, max, unit, error }) {
  return (
    <FormField label={label} htmlFor={id} error={error}>
      <div className="flex flex-wrap items-center gap-2">
        <Choice label={label} options={presets.map((n) => ({ value: n, label: `${n}` }))} value={Number(value)} onChange={onChange} />
        <span className="inline-flex items-center gap-2 text-[13px] text-stone-500">
          or
          <input
            id={id}
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            value={value}
            aria-invalid={error ? "true" : undefined}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
            className="field !w-20"
          />
          {unit}
        </span>
      </div>
    </FormField>
  );
}
