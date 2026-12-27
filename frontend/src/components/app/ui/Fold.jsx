import { useState } from "react";
import { ChevronDown } from "lucide-react";

/** A long part of a page, closed until it is wanted. The browser's own, so search in the page and the keyboard work.
    `lazy`: what is inside is heavy, so it is only made when the part is first opened. */
export function Fold({ title, hint, open = false, lazy = false, children }) {
  const [seen, setSeen] = useState(open || !lazy);
  return (
    <details open={open} onToggle={(e) => e.currentTarget.open && setSeen(true)} className="surface group">
      <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-4 rounded-2xl px-5 py-3 [&::-webkit-details-marker]:hidden sm:px-6">
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold leading-6 text-ink">{title}</span>
          {hint && <span className="block text-[13px] leading-5 text-stone-500">{hint}</span>}
        </span>
        <ChevronDown size={18} aria-hidden className="shrink-0 text-stone-500 transition-transform duration-150 group-open:rotate-180" />
      </summary>
      <div className="border-t border-[var(--line)] p-5 sm:p-6">{seen && children}</div>
    </details>
  );
}
