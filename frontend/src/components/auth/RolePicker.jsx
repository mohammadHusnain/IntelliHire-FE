import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { ROLE_CATEGORIES } from "@/data/rolesData";
import FieldError from "./FieldError";

/** The role a candidate prepares for: a list of all roles that can be searched. `onPoint` tells which one is looked at. */
export default function RolePicker({ value, onChange, onPoint, error }) {
  const id = useId();
  const button = useRef(null);
  const list = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);

  const q = query.trim().toLowerCase();
  const groups = ROLE_CATEGORIES.map((c) => ({ ...c, roles: c.roles.filter((r) => r.toLowerCase().includes(q)) })).filter((c) => c.roles.length > 0);
  const found = groups.flatMap((c) => c.roles);

  const show = () => {
    setOpen(true);
    setActive(found.indexOf(value));
  };
  const close = () => {
    setOpen(false);
    setQuery("");
    setActive(-1);
  };
  const leave = () => {
    close();
    button.current.focus();
  };
  const choose = (role) => {
    onChange(role);
    leave();
  };

  const looked = open ? (found[active] ?? null) : null;
  useEffect(() => { onPoint?.(looked); }, [looked, onPoint]);

  useEffect(() => {
    if (open) list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!found.length) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive(active < 0 && step < 0 ? found.length - 1 : (active + step + found.length) % found.length);
    } else if (e.key === "Enter") {
      e.preventDefault(); // it picks a role, it does not send the form
      if (found[active]) choose(found[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      leave();
    }
  };

  return (
    <div onBlur={(e) => open && !e.currentTarget.contains(e.relatedTarget) && close()}>
      <span id={`${id}-label`} className="auth-label mb-2 block">Target role</span>
      <div className="relative">
        <button
          ref={button}
          type="button"
          onClick={() => (open ? close() : show())}
          onKeyDown={(e) => { if (!open && e.key === "ArrowDown") { e.preventDefault(); show(); } }}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-labelledby={`${id}-label ${id}-value`}
          aria-invalid={error ? "true" : undefined}
          data-open={open}
          className="field flex items-center justify-between gap-3 text-left"
        >
          <span id={`${id}-value`} className={`truncate ${value ? "" : "text-[var(--grey-500)]"}`}>{value || "Search or select a role"}</span>
          <ChevronDown size={20} strokeWidth={1.75} aria-hidden className={`shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </button>

        {open && (
          <div className="auth-pop">
            <div className="flex items-center gap-3 border-b border-[var(--line)] px-4">
              <Search size={18} strokeWidth={1.75} aria-hidden className="shrink-0 text-[var(--grey-500)]" />
              <input
                autoFocus
                type="text"
                role="combobox"
                aria-label="Search roles"
                aria-expanded="true"
                aria-controls={`${id}-list`}
                aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
                autoComplete="off"
                placeholder="Search roles"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setActive(e.target.value.trim() ? 0 : -1); }}
                onKeyDown={onKeyDown}
                className="auth-search"
              />
            </div>
            {/* The search field keeps the focus, so the arrow keys go on working after a click. */}
            <div ref={list} id={`${id}-list`} role="listbox" aria-label="Roles" onMouseDown={(e) => e.preventDefault()} className="max-h-64 overflow-y-auto overscroll-contain p-2">
              {groups.map(({ category, roles }) => (
                <div key={category} role="group" aria-label={category}>
                  <p aria-hidden className="px-3 pb-1 pt-3 text-[14px] text-[var(--grey-500)]">{category}</p>
                  {roles.map((role) => {
                    const n = found.indexOf(role);
                    return (
                      <div
                        key={role}
                        id={`${id}-${n}`}
                        role="option"
                        aria-selected={role === value}
                        data-active={n === active}
                        onClick={() => choose(role)}
                        onMouseMove={() => n !== active && setActive(n)}
                        className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-[16px] text-ink data-[active=true]:bg-brand-soft"
                      >
                        {role}
                        {role === value && <Check size={18} strokeWidth={2} aria-hidden />}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
            <p role="status" className={found.length ? "sr-only" : "px-5 pb-5 text-[15px]"}>{found.length ? "" : `No role matches “${query.trim()}”`}</p>
          </div>
        )}
      </div>
      <FieldError>{error}</FieldError>
    </div>
  );
}
