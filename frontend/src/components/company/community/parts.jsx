import { Loader2 } from "lucide-react";
import { Avatar } from "@/components/app/HeaderMenus";
import { Badge } from "@/components/app/primitives";

export const PeopleList = ({ children }) => <ul className="surface divide-y divide-[var(--line)]">{children}</ul>;

/** A candidate as `profile_summary` gives them: never an email, a phone number or a CV. `meta` is one more line about them, `action` what can be done. */
export function PersonRow({ person, meta, action, children }) {
  return (
    <li className="px-4 py-4 sm:px-5">
      <div className="flex items-start gap-3">
        <Avatar name={person?.name || ""} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-medium leading-5 text-ink">{person?.name || "Candidate unavailable"}</p>
          {person?.headline && <p className="truncate text-[13px] leading-5 text-stone-600">{person.headline}</p>}
          {person && <p className="truncate text-[13px] leading-5 text-stone-500">{[person.institution, person.degree].filter(Boolean).join(", ") || "No education recorded"}</p>}
          {person?.skills?.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{person.skills.slice(0, 8).map((skill) => <Badge key={skill} tone="neutral">{skill}</Badge>)}</div>}
          {meta && <p className="mt-2 text-[13px] leading-5 text-stone-500">{meta}</p>}
        </div>
        {action && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">{action}</div>}
      </div>
      {children && <div className="mt-3 space-y-3 sm:pl-12">{children}</div>}
    </li>
  );
}

/** A form's button that shows it is working. */
export const SaveButton = ({ busy, className = "btn-primary", children, ...rest }) => (
  <button type="submit" disabled={busy} className={className} {...rest}>{busy && <Loader2 size={16} aria-hidden className="animate-spin" />} {children}</button>
);
