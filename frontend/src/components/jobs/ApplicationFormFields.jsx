import DateField from "@/components/shared/pick/DateField";
import Select from "@/components/shared/pick/Select";
import FileField from "./FileField";

const inputCls = "field";

/**
 * The questions of an application form, built from a form schema (GET .../form-preview/ or the public schema).
 * `values` maps a field key to a string, an array of strings (multiple choice) or a File.
 * With `readOnly` it only shows what candidates will fill in.
 */
export default function ApplicationFormFields({ fields, values = {}, onChange = () => {}, errors = {}, readOnly = false, idPrefix = "f" }) {
  return (
    <div className="space-y-5">
      {fields.map((f) => {
        const id = `${idPrefix}-${f.key}`;
        const error = errors[f.key];
        const value = values[f.key];
        const labelOf = (option) => f.option_labels?.[option] || option;
        const label = (
          <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-stone-700">
            {f.label}
            {f.required ? <span className="text-brand" aria-hidden> *</span> : <span className="ml-1 text-stone-400">(optional)</span>}
          </label>
        );
        let control;
        switch (f.type) {
          case "long_text":
            control = <textarea id={id} rows={4} maxLength={f.max_length || undefined} value={value || ""} onChange={(e) => onChange(f.key, e.target.value)} disabled={readOnly} aria-invalid={error ? "true" : undefined} className={`${inputCls} !h-auto resize-none py-3`} />;
            break;
          case "single_choice":
            control = (
              <Select
                id={id}
                value={value || ""}
                onChange={(picked) => onChange(f.key, picked)}
                disabled={readOnly}
                invalid={Boolean(error)}
                options={[...(f.required ? [] : [{ value: "", label: "No answer" }]), ...f.options.map((o) => ({ value: o, label: labelOf(o) }))]}
              />
            );
            break;
          case "multiple_choice": {
            const chosen = Array.isArray(value) ? value : [];
            control = (
              <fieldset id={id} className="space-y-2" aria-invalid={error ? "true" : undefined}>
                {f.options.map((o) => (
                  <label key={o} className="flex items-center gap-2.5 text-[14px] text-stone-700">
                    <input
                      type="checkbox"
                      checked={chosen.includes(o)}
                      disabled={readOnly}
                      onChange={(e) => onChange(f.key, e.target.checked ? [...chosen, o] : chosen.filter((x) => x !== o))}
                    />
                    {o}
                  </label>
                ))}
              </fieldset>
            );
            break;
          }
          case "file":
            control = (
              <FileField id={id} file={value instanceof File ? value : null} onChange={(picked) => onChange(f.key, picked)} accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={readOnly} invalid={Boolean(error)} />
            );
            break;
          case "date":
            control = <DateField id={id} value={value || ""} onChange={(picked) => onChange(f.key, picked)} disabled={readOnly} invalid={Boolean(error)} />;
            break;
          default: {
            const type = { number: "number", email: "email", url: "url" }[f.type] || "text";
            control = <input id={id} type={type} maxLength={type === "text" ? f.max_length || undefined : undefined} value={value || ""} onChange={(e) => onChange(f.key, e.target.value)} disabled={readOnly} aria-invalid={error ? "true" : undefined} className={inputCls} />;
          }
        }
        return (
          <div key={f.key}>
            {label}
            {control}
            {f.help_text && <p className="mt-1.5 text-[12.5px] text-stone-500">{f.help_text}</p>}
            {error && <p role="alert" className="mt-1.5 text-[12.5px] text-red-600">{error}</p>}
          </div>
        );
      })}
    </div>
  );
}
