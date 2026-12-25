import { useState } from "react";
import { Search, X } from "lucide-react";
import { ROLE_SKILLS, SKILLS_LIST } from "@/data/skillsData";
import FieldError from "./FieldError";

/** The skills of a candidate: the chosen ones on top, below them suggestions for the chosen role. */
export default function SkillPicker({ role, skills, max, onToggle, error }) {
  const [query, setQuery] = useState("");
  const q = query.toLowerCase();
  const full = skills.length >= max;
  const free = (names) => names.filter((s) => s.toLowerCase().includes(q) && !skills.includes(s));
  const forRole = ROLE_SKILLS[role];
  const sections = (forRole ? forRole.map((sec) => ({ ...sec, skills: free(sec.skills) })) : [{ label: "Popular skills", skills: free(SKILLS_LIST).slice(0, 40) }]).filter((sec) => sec.skills.length > 0);

  return (
    <fieldset data-invalid={Boolean(error)}>
      <legend className="flex w-full items-baseline justify-between">
        Skills <span className="text-[14px] font-normal tabular-nums text-[var(--grey-700)]">{skills.length} of {max}</span>
      </legend>

      <div className="mt-2 flex h-[52px] items-center gap-3 rounded-xl border border-[var(--line-strong)] bg-white px-4 focus-within:border-ink focus-within:outline focus-within:outline-1 focus-within:outline-ink">
        <Search size={18} strokeWidth={1.75} aria-hidden className="shrink-0 text-[var(--grey-500)]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          aria-label="Search skills"
          placeholder={forRole ? `Search ${role} skills` : "Search skills"}
          className="auth-search"
        />
      </div>
      <FieldError>{error}</FieldError>

      {skills.length > 0 && (
        <ul aria-label="Chosen skills" className="mt-4 flex flex-wrap gap-2">
          {skills.map((skill) => (
            <li key={skill}>
              <button type="button" onClick={() => onToggle(skill)} aria-label={`Remove ${skill}`} className="auth-chip auth-chip-on">
                {skill} <X size={16} strokeWidth={2} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="auth-skills mt-4">
        {sections.map((sec) => (
          <div key={sec.label} className="mb-5">
            <p className="mb-2 text-[14px] text-[var(--grey-700)]">{sec.label}</p>
            <div className="flex flex-wrap gap-2">
              {sec.skills.map((skill) => (
                <button key={skill} type="button" onClick={() => onToggle(skill)} disabled={full} className="auth-chip">+ {skill}</button>
              ))}
            </div>
          </div>
        ))}
        {sections.length === 0 && <p className="py-4 text-[15px]">{query ? `No skill matches “${query}”` : "Every suggested skill is selected"}</p>}
      </div>
      {!role && <p className="mt-2 text-[14px]">Pick a target role to see the skills for it.</p>}
    </fieldset>
  );
}
