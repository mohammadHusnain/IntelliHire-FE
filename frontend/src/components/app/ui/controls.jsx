import { ChevronDown, ChevronLeft, ChevronRight, Search, X } from "lucide-react";

export function Segmented({ options, value, onChange, size = "md", className = "", ariaLabel }) {
  const at = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`relative inline-grid rounded-xl bg-stone-100 p-1 ${className}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute bottom-1 left-1 top-1 rounded-lg border border-[var(--line)] bg-white transition-transform duration-150"
        style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${at * 100}%)` }}
      />
      {options.map((o) => {
        const on = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.ariaLabel}
            onClick={() => onChange(o.value)}
            className={`relative z-10 flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-[13px] font-medium transition-colors ${size === "sm" ? "h-8 px-3" : "h-9 px-4"} ${on ? "text-ink" : "text-stone-500 hover:text-ink"}`}
          >
            {Icon && <Icon size={16} aria-hidden />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${checked ? "bg-ink" : "bg-[#8F8882]"}`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-white transition-transform duration-150 ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`} />
    </button>
  );
}

export function SearchField({ value, onChange, placeholder = "Search", className = "" }) {
  return (
    <div className={`relative ${className}`}>
      <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="field pl-9 pr-10" />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Clear search" className="icon-btn absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-ink">
          <X size={16} />
        </button>
      )}
    </div>
  );
}

/** One filter with a few answers, in a line that scrolls sideways on a phone. */
export function FilterPills({ options, value, onChange, label }) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={`h-11 shrink-0 rounded-xl px-3 text-[14px] font-medium transition-colors focus-visible:!outline-offset-[-2px] disabled:opacity-40 sm:h-9 ${on ? "bg-stone-100 text-ink" : "text-stone-500 hover:text-ink"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** The browser's own select, so it works with every keyboard and phone, in our frame. */
export function Select({ value, onChange, options, label, className = "" }) {
  return (
    <label className={`relative block ${className}`}>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="field cursor-pointer appearance-none truncate pl-3 pr-9 font-medium">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown size={16} aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-stone-500" />
    </label>
  );
}

export function Tabs({ value, onChange, options }) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-6 overflow-x-auto border-b border-[var(--line)] px-4 sm:mx-0 sm:px-0" role="tablist">
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={`-mb-px flex h-11 shrink-0 items-center gap-2 border-b-2 text-[14px] font-medium transition-colors focus-visible:!outline-offset-[-2px] ${on ? "border-ink text-ink" : "border-transparent text-stone-500 hover:text-ink"}`}
          >
            {o.label}
            {o.count > 0 && <span className={`tabular-nums text-[13px] ${o.alert ? "rounded-md bg-amber-100 px-1.5 font-semibold text-amber-800" : "font-normal text-stone-500"}`}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Under a list the server sends in pages: how many there are, which page this is, and the way to the others. */
export function Pager({ page, onPage, hasNext, hasPrevious = page > 1, pages, total, busy = false, className = "" }) {
  const more = hasPrevious || hasNext;
  if (!more && !total) return null;
  const step = "btn-secondary !w-[var(--btn-h)] !px-0";
  return (
    <nav aria-label="Pages" className={`flex min-h-[var(--btn-h)] items-center justify-between gap-4 text-[13px] tabular-nums text-stone-500 ${className}`}>
      <span>{total}</span>
      {more && (
        <div className="flex items-center gap-2">
          <span className="mr-2">{pages ? `Page ${page} of ${pages}` : `Page ${page}`}</span>
          <button type="button" aria-label="Previous page" onClick={() => onPage(Math.max(1, page - 1))} disabled={!hasPrevious || busy} className={step}><ChevronLeft size={16} /></button>
          <button type="button" aria-label="Next page" onClick={() => onPage(page + 1)} disabled={!hasNext || busy} className={step}><ChevronRight size={16} /></button>
        </div>
      )}
    </nav>
  );
}
