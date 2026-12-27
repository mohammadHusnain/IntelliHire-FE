import { useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { SearchField } from "./controls";

/**
 * Above a list: search, the one or two filters used most (`children`), and the rest behind "Filters" (`more`).
 * On a phone every filter waits behind that button. `chips` ([{ label, onRemove }]) say what is filtered now.
 * A list the server can't search has no `onChange` and no search box.
 */
export function FilterBar({ value, onChange, placeholder, children, more, chips = [], onClear }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {onChange && <SearchField value={value} onChange={onChange} placeholder={placeholder} className="min-w-0 flex-1 basis-56" />}
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={`btn-secondary sm:order-last ${more ? "" : "sm:hidden"}`}>
          <SlidersHorizontal size={16} aria-hidden /> Filters
        </button>
        <div className={`${open ? "grid" : "hidden"} w-full gap-2 sm:flex sm:w-auto`}>{children}</div>
      </div>
      {more && <div className={`${open ? "grid" : "hidden"} surface mt-3 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4`}>{more}</div>}
      {chips.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <button key={c.label} type="button" onClick={c.onRemove} aria-label={`Remove filter: ${c.label}`} className="inline-flex min-h-[32px] items-center gap-1.5 rounded-xl bg-stone-200/70 pl-3 pr-2 text-[13px] text-ink transition-colors hover:bg-stone-200">
              {c.label} <X size={14} aria-hidden />
            </button>
          ))}
          <button type="button" onClick={onClear} className="quiet-link ml-1">Clear all</button>
        </div>
      )}
    </div>
  );
}
