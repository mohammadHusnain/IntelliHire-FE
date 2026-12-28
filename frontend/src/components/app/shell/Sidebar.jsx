import { Link, NavLink } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import BrandLogo from "@/components/shared/BrandLogo";
import { ProgressBar } from "@/components/app/data/Score";
import { isNavActive } from "@/lib/nav";

function NavRow({ item, active, onNavigate }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      className={`relative flex h-11 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition-colors lg:h-9 ${active ? "bg-[var(--side-active)] text-[var(--side-strong)]" : "text-[var(--side-text)] hover:bg-[var(--side-hover)] hover:text-[var(--side-strong)]"}`}
    >
      {active && <span aria-hidden="true" className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-[var(--side-mark,rgb(var(--brand-rgb)))]" />}
      <Icon size={18} aria-hidden="true" className="shrink-0" />
      <span className="flex-1 truncate">{item.label}</span>
      {item.count > 0 && (
        <span className={`text-[12px] tabular-nums ${item.alert ? "rounded-md bg-amber-100 px-1.5 font-semibold text-amber-800" : "text-[var(--side-quiet)]"}`}>{item.count}</span>
      )}
    </NavLink>
  );
}

/** The portal's menu: beside the page from 1024px, in a drawer below it. Its colours are the --side values of styles/portal.css. `brand` takes the place of our logo at the top. */
export function Sidebar({ pathname, onNavigate, homeTo, brand, brandTag, dark = false, nav, renderTop, renderBottom, navLabel }) {
  return (
    <div className={`flex h-full flex-col ${dark ? "on-dark" : ""}`}>
      <div className="flex h-16 shrink-0 items-center gap-3 px-5">
        {brand || <BrandLogo to={homeTo} tone={dark ? "light" : "dark"} />}
        {brandTag && <span className="text-[13px] font-medium text-[var(--side-quiet)]">{brandTag}</span>}
      </div>
      {renderTop && <div className="px-3 pb-2 empty:hidden">{renderTop(onNavigate)}</div>}
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-3" aria-label={navLabel}>
        {nav.map((group) => (
          <div key={group.group}>
            <p className="px-3 pb-1 text-[12px] font-medium leading-5 text-[var(--side-quiet)]">{group.group}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.to}><NavRow item={item} active={isNavActive(pathname, item)} onNavigate={onNavigate} /></li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {renderBottom && renderBottom(onNavigate)}
    </div>
  );
}

export function SidebarUserCard({ avatar, name, subtitle }) {
  return (
    <div className="flex items-center gap-3 border-t border-[var(--side-line)] px-5 py-3">
      {avatar}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-medium text-[var(--side-strong)]">{name}</p>
        <p className="truncate text-[12px] text-[var(--side-quiet)]">{subtitle}</p>
      </div>
    </div>
  );
}

export function SidebarCallout({ to, onClick, title, text, percent }) {
  return (
    <Link to={to} onClick={onClick} className="mx-3 mb-3 block rounded-xl px-3 py-3 transition-colors hover:bg-[var(--side-hover)]">
      <span className="flex items-center justify-between gap-2 text-[13px] font-medium text-[var(--side-strong)]">{title}<ChevronRight size={16} aria-hidden="true" className="text-[var(--side-quiet)]" /></span>
      {percent != null && <ProgressBar value={percent} className="mt-2" />}
      {text && <span className="mt-2 block text-[12px] leading-4 text-[var(--side-quiet)]">{text}</span>}
    </Link>
  );
}
