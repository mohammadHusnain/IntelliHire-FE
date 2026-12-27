import { Check } from "lucide-react";

const LEVELS = [["Too short", "bg-red-600"], ["Weak", "bg-red-600"], ["Fair", "bg-amber-500"], ["Good", "bg-emerald-600"], ["Strong", "bg-emerald-600"]];

const strengthOf = (p) => [p.length >= 8, /[A-Z]/.test(p), /[0-9]/.test(p), /[^A-Za-z0-9]/.test(p)].filter(Boolean).length;

/** The two rules the server checks that can be seen while typing, and how strong the password is. */
export default function PasswordRules({ id, password }) {
  const rules = [["At least 8 characters", password.length >= 8], ["Not only numbers", /\D/.test(password)]];
  const score = strengthOf(password);
  const [label, tone] = LEVELS[score];
  return (
    <div id={id} className="mt-3 text-[14px]">
      <ul className="flex flex-wrap gap-x-5 gap-y-1">
        {rules.map(([rule, met]) => (
          <li key={rule} className={`flex items-center gap-1.5 ${met ? "text-ink" : ""}`}>
            <span aria-hidden className={`flex h-4 w-4 items-center justify-center rounded-full border ${met ? "border-ink bg-ink text-white" : "border-[var(--grey-500)]"}`}>{met && <Check size={10} strokeWidth={3} className="auth-land" />}</span>
            {rule}
            <span className="sr-only">{met ? ", done" : ", not yet"}</span>
          </li>
        ))}
      </ul>
      {password && (
        <p className="mt-3 flex items-center gap-3">
          <span aria-hidden className="flex flex-1 gap-1">
            {[1, 2, 3, 4].map((n) => (
              <span key={n} className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--line)]">
                <span className={`block h-full origin-left rounded-full transition-transform duration-300 ease-[var(--ease-premium)] ${tone}`} style={{ transform: `scaleX(${score >= n ? 1 : 0})` }} />
              </span>
            ))}
          </span>
          <span className="w-16 text-right font-medium text-ink"><span className="sr-only">Password strength: </span>{label}</span>
        </p>
      )}
    </div>
  );
}
