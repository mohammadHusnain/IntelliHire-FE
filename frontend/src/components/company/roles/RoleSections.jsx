import useReducedMotion from "@/hooks/useReducedMotion";

// Which fields sit in which part of the form: what is missing or wrong is counted per part.
const SECTIONS = [
  { id: "role-basics", label: "The basics", keys: ["title", "department", "employmentType", "workMode", "location", "openings"] },
  { id: "role-about", label: "About the role", keys: ["description", "responsibilities"] },
  { id: "role-person", label: "Who you're looking for", keys: ["requiredSkills", "softSkills", "minExperienceYears", "educationLevel"] },
  { id: "role-pay", label: "Pay", keys: ["salaryMin", "salaryMax", "salaryCurrency"] },
  { id: "role-deadline", label: "Deadline", keys: ["deadline"] },
  { id: "role-hiring", label: "Hiring mode", keys: [] },
  { id: "role-questions", label: "Application form", keys: [] },
];

/** The parts of the role form, beside it on wide screens. `missing` is keyed by field: what a published role still needs. */
export default function RoleSections({ missing, className = "" }) {
  const still = useReducedMotion();
  const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
  return (
    <nav aria-label="Parts of the role" className={className}>
      <ul>
        {SECTIONS.map(({ id, label, keys }) => {
          const n = keys.filter((k) => missing[k]).length;
          return (
            <li key={id}>
              <button type="button" onClick={() => go(id)} className="flex min-h-[40px] w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-[14px] font-medium text-stone-600 transition-colors hover:bg-stone-200/60 hover:text-ink">
                {label}
                {n > 0 && <span className="shrink-0 text-[12px] font-normal tabular-nums text-stone-500">{n} to add</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
