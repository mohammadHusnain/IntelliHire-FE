import { useId } from "react";
import { Building2, User } from "lucide-react";
import FieldError from "./FieldError";

const TYPES = [
  { value: "individual", icon: User, title: "Practise interviews", sub: "I'm a candidate" },
  { value: "company", icon: Building2, title: "Hire talent", sub: "I represent a company" },
];

/** Candidate or company. Real radio buttons under the two cards, so the arrow keys work as everywhere. */
export default function AccountType({ value, onChange, error }) {
  const name = useId();
  return (
    <fieldset data-invalid={Boolean(error)}>
      <legend className="mb-2">I want to</legend>
      <div className="grid grid-cols-2 gap-3">
        {TYPES.map(({ value: type, icon: Icon, title, sub }) => (
          <div key={type} className="auth-choice">
            <input type="radio" name={name} value={type} checked={value === type} onChange={() => onChange(type)} aria-label={`${title}: ${sub}`} />
            <div aria-hidden="true">
              <i className="auth-ink" />
              <span className="flex items-center justify-between">
                <Icon size={24} strokeWidth={1.5} />
                <span className="auth-choice-dot" />
              </span>
              <span className="mt-6 block text-[17px] font-medium leading-[1.2] tracking-[-0.01em]">{title}</span>
              <span className="mt-1 block text-[14px] leading-[1.35] text-[var(--grey-700)]">{sub}</span>
            </div>
          </div>
        ))}
      </div>
      <FieldError>{error}</FieldError>
    </fieldset>
  );
}
