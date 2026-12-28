import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

/** The top of every page: its name, and the one thing you do here. `context` says whose page it is (a role, a language) when the name alone does not. */
export function PageHeader({ back, picture, context, title, subtitle, actions, beside = false }) {
  const header = (
    <header className={`mb-6 flex gap-4 sm:mb-8 sm:flex-row sm:items-start sm:justify-between ${beside ? "justify-between" : "flex-col"}`}>
      {picture}
      <div className="min-w-0 sm:mr-auto">
        <h1 className="text-[24px] font-semibold leading-8 tracking-[-0.015em] text-ink [overflow-wrap:anywhere] sm:text-[28px] sm:leading-9">{title}</h1>
        {context && <p className="mt-1 text-[14px] font-medium text-ink">{context}</p>}
        {subtitle && <p className="mt-1 max-w-2xl text-[14px] leading-6 text-stone-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
  if (!back) return header;
  return (
    <div>
      <Link to={back.to} className="mb-3 inline-flex items-center gap-2 text-[14px] leading-5 text-stone-600 hover:text-ink"><ArrowLeft size={16} aria-hidden /> {back.label}</Link>
      {header}
    </div>
  );
}
