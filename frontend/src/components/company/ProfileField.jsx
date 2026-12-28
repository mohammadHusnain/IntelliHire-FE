import { useId } from "react";
import { FormField, Select } from "@/components/app/primitives";
import { ABOUT_MAX, INDUSTRIES, SIZES } from "@/lib/companyProfileForm";

const FIELDS = {
  companyName: { label: "Company name", placeholder: "Acme Inc.", autoComplete: "organization" },
  industry: { label: "Industry", blank: "Select an industry", options: INDUSTRIES.map((value) => ({ value, label: value })) },
  companySize: { label: "Team size", blank: "Select a size", none: "Not specified", options: SIZES },
  website: { label: "Website", type: "url", placeholder: "https://yourcompany.com" },
  location: { label: "Location", placeholder: "City, Country" },
  phone: { label: "Contact phone", type: "tel", placeholder: "+92 300 1234567", autoComplete: "tel" },
  description: { label: "About the company", long: true, placeholder: "Your mission, culture and what makes your team a great place to work." },
};

/** One field of the company profile, by its name in the form. */
export default function ProfileField({ name, form, errors, onChange, disabled, aside }) {
  const id = useId();
  const { label, long, options, blank, none, ...rest } = FIELDS[name];
  const value = form[name] || "";
  const props = { id, value, disabled, "aria-invalid": errors[name] ? "true" : undefined, onChange: (e) => onChange(name, long ? e.target.value.slice(0, ABOUT_MAX) : e.target.value) };
  // A company may have been saved with an industry that is not on the list.
  const choices = options && (value && !options.some((o) => o.value === value) ? [...options, { value, label: value }] : options);
  return (
    <FormField label={label} htmlFor={id} error={errors[name]} aside={long ? `${value.length}/${ABOUT_MAX}` : aside}>
      {long ? <textarea rows={5} {...props} {...rest} className="field !h-auto resize-y py-3 leading-6" />
        : options ? (
          <Select id={id} value={value} disabled={disabled} invalid={Boolean(errors[name])} onChange={(picked) => onChange(name, picked)} options={value && none ? [...choices, { value: "", label: none }] : choices} placeholder={blank} searchLabel={`Search ${label.toLowerCase()}`} />
        ) : <input type="text" {...props} {...rest} className="field" />}
    </FormField>
  );
}
