import { Check } from "lucide-react";
import { Card, CardHeader, PageHeader } from "./primitives";

/** A settings page: its sections by name at the side (a row above, on a phone) and the open one beside them. sections: [{ id, label }] */
export function SettingsLayout({ subtitle, sections, open, onOpen, children }) {
  return (
    <div>
      <PageHeader title="Settings" subtitle={subtitle} />
      <div className="grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8">
        <nav aria-label="Settings sections" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <ul className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
            {sections.map((s) => (
              <li key={s.id} className="shrink-0">
                <button type="button" onClick={() => onOpen(s.id)} aria-current={open === s.id ? "page" : undefined}
                  className={`flex h-11 w-full items-center whitespace-nowrap rounded-xl px-3 text-left text-[14px] font-medium transition-colors focus-visible:!outline-offset-[-2px] lg:h-10 ${open === s.id ? "bg-stone-100 text-ink" : "text-stone-600 hover:text-ink"}`}>
                  {s.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 space-y-6">{children}</div>
      </div>
    </div>
  );
}

/** One card of a settings section. `saved` changes each time something was stored, and says so for a moment. */
export function Panel({ title, hint, saved = 0, className = "", children }) {
  return (
    <Card className={`p-5 sm:p-6 ${className}`}>
      <CardHeader title={title} subtitle={hint} action={saved > 0 && <span key={saved} role="status" className="animate-saved flex items-center gap-1.5 text-[13px] font-medium text-emerald-700"><Check size={16} aria-hidden /> Saved</span>} />
      <div className="mt-5">{children}</div>
    </Card>
  );
}
