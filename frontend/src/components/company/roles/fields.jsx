import { LIMITS } from "@/lib/jobMap";

const labelClass = "mb-1.5 flex items-baseline justify-between gap-3 text-[13px] font-medium";
const problem = (error) => ({ "aria-invalid": error ? "true" : undefined });

function Note({ error, hint }) {
  if (error) return <p role="alert" className="mt-1.5 text-[13px] leading-5 text-red-700">{error}</p>;
  return hint ? <p className="mt-1.5 text-[13px] leading-5 text-stone-500">{hint}</p> : null;
}

/** A labelled select of the role form. `blank` is the text of the empty choice. */
export function SelectField({ id, label, value, onChange, options, error, disabled, blank, hint }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} {...problem(error)} className="field cursor-pointer">
        {blank !== undefined && <option value="">{blank}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <Note error={error} hint={hint} />
    </div>
  );
}

/** A long text of the role form, with its length. */
export function TextArea({ id, label, value, onChange, error, disabled, rows = 6, hint }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        <span>{label}</span>
        <span className="text-[12px] font-normal tabular-nums text-stone-500">{value.length.toLocaleString()}/{LIMITS.text.toLocaleString()}</span>
      </label>
      <textarea id={id} rows={rows} value={value} maxLength={LIMITS.text} onChange={(e) => onChange(e.target.value)} disabled={disabled} {...problem(error)} className="field !h-auto resize-y py-3 leading-6" />
      <Note error={error} hint={hint} />
    </div>
  );
}
