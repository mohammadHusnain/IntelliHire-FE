import { useId, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { ROLE_CATEGORIES } from "@/data/rolesData";
import HandArrow from "./HandArrow";
import PillButton from "./PillButton";

const ALL = ROLE_CATEGORIES.flatMap((c) => c.roles.map((name) => ({ name, category: c.category })));
const POPULAR = ["Frontend Developer", "Backend Developer", "Machine Learning Engineer", "Data Scientist", "DevOps Engineer", "Site Reliability Engineer (SRE)"];
const SUGGESTED = ALL.filter((r) => POPULAR.includes(r.name));

/** Role search. Opens the candidate sign-up with the chosen role; `onPreview` reports the role being pointed at. */
export default function RoleSearch({ onPreview }) {
  const navigate = useNavigate();
  const id = useId();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(-1);

  const q = query.trim().toLowerCase();
  const results = useMemo(() => (q ? ALL.filter((r) => r.name.toLowerCase().includes(q)).slice(0, 6) : SUGGESTED), [q]);
  const open = focused && results.length > 0;
  const noMatch = focused && results.length === 0;

  const point = (i) => {
    setActive(i);
    if (results[i]) onPreview?.(results[i].name);
  };

  const choose = (role) => {
    const params = new URLSearchParams({ role: "individual" });
    if (role) params.set("target", role);
    navigate(`/register?${params}`);
  };

  const onSubmit = (e) => {
    e.preventDefault();
    const exact = ALL.find((r) => r.name.toLowerCase() === q);
    const only = q && results.length === 1 ? results[0] : null;
    choose(((open && results[active]) || exact || only)?.name);
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!results.length) return;
      e.preventDefault();
      setFocused(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      point(active < 0 && step < 0 ? results.length - 1 : (active + step + results.length) % results.length);
    } else if (e.key === "Escape") {
      setFocused(false);
      setActive(-1);
    }
  };

  return (
    <form role="search" onSubmit={onSubmit} className="relative w-full text-left">
      <label
        htmlFor={`${id}-input`}
        className="mb-3 block text-center text-[15px] font-medium text-ink lg:absolute lg:right-[calc(100%+88px)] lg:top-0 lg:mb-0 lg:w-[8.5rem] lg:-rotate-3 lg:text-right lg:leading-[1.3]"
      >
        Which role are you preparing for?
      </label>
      <HandArrow className="absolute right-[calc(100%+4px)] top-1 hidden w-[80px] text-ink lg:block" />
      <div className="lp-search flex h-16 items-center rounded-full pl-5 pr-2">
        <Search size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-[var(--grey-500)]" />
        <input
          id={`${id}-input`}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
          autoComplete="off"
          value={query}
          placeholder="Data Analyst"
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(-1);
            setFocused(true);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={onKeyDown}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-[17px] text-ink outline-none placeholder:text-[var(--grey-500)]"
        />
        <PillButton type="submit" aria-label="Start practising" arrow className="w-12 shrink-0 !px-0 sm:w-auto sm:!px-6">
          <span className="hidden sm:inline">Start practising</span>
        </PillButton>
      </div>

      <ul
        id={`${id}-list`}
        role="listbox"
        aria-label="Matching roles"
        hidden={!open}
        className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-[14px] border border-[var(--line-strong)] bg-white p-2 shadow-[0_16px_32px_-20px_rgb(10_10_10/0.35)]"
      >
        {results.map((r, i) => (
          <li
            key={r.name}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            onMouseDown={(e) => {
              e.preventDefault();
              choose(r.name);
            }}
            onMouseEnter={() => point(i)}
            className={`flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-[8px] px-3 py-2 ${i === active ? "bg-brand-soft" : ""}`}
          >
            <span className="text-[16px] font-medium text-ink">{r.name}</span>
            <span className="shrink-0 text-[14px] text-[var(--grey-700)]">{r.category}</span>
          </li>
        ))}
      </ul>
      <p role="status" className={noMatch ? "absolute left-0 top-full mt-2 text-[14px]" : "sr-only"}>
        {noMatch ? "No role matches. You can still sign up and pick one there" : ""}
      </p>
    </form>
  );
}
