import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck, ChevronDown, LogOut } from "lucide-react";
import useDismiss from "@/hooks/useDismiss";
import { initials, relativeTime } from "@/lib/candidateStats";

/**
 * tone="dark" is a company or an admin, everyone else is a person. `photo` is a person (a circle, cropped to fill);
 * `logo` is a company (a rounded square, never cropped). A picture that cannot be loaded gives way to the initials.
 */
export function Avatar({ name, photo, logo, size = 36, className = "", tone = "person" }) {
  const [broken, setBroken] = useState(null);
  const src = logo || photo;
  const shape = logo ? "rounded-[10px] bg-white object-contain ring-1 ring-[var(--line)]" : "rounded-full object-cover";
  return src && src !== broken ? (
    <img src={src} alt="" width={size} height={size} onError={() => setBroken(src)} className={`shrink-0 ${shape} ${className}`} style={{ width: size, height: size }} />
  ) : (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full font-medium ${tone === "dark" ? "bg-[var(--side-chip,#292524)] text-[var(--side-chip-text,#FFFFFF)]" : "bg-[#E7E2DB] text-ink"} ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(11, size * 0.36) }}
    >
      {initials(name)}
    </span>
  );
}

/** list: [{ id, title, body, to, createdAt, read }] */
export function NotificationsPopover({
  list,
  onRead,
  onReadAll,
  unreadCount,
  onOpen,
  loading = false,
  loadingMore = false,
  hasMore = false,
  onLoadMore,
  readAllBusy = false,
  error = "",
  onRetry,
  emptyText = "You are all caught up.",
}) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const navigate = useNavigate();
  const unread = unreadCount ?? list.filter((n) => !n.read).length;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => { const next = !v; if (next) onOpen?.(); return next; })}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
        className="touch icon-btn relative flex h-10 w-10 items-center justify-center rounded-xl text-stone-600 hover:bg-stone-100 hover:text-ink"
      >
        <Bell size={18} />
        {unread > 0 && (
          <span aria-hidden="true" className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-[var(--page)] bg-brand" />
        )}
      </button>
      {open && (
        <div className="animate-fade-in-up absolute right-0 top-full z-50 mt-2 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-float">
          <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
            <p className="text-[14px] font-semibold text-ink">
              Notifications {unread > 0 && <span className="ml-1 text-[13px] font-normal text-stone-500">{unread} new</span>}
            </p>
            {unread > 0 && onReadAll && (
              <button type="button" onClick={onReadAll} disabled={readAllBusy} className="inline-flex items-center gap-1 text-[13px] font-medium text-stone-600 hover:text-ink disabled:opacity-50">
                <CheckCheck size={14} /> Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-[360px] overflow-y-auto p-1.5">
            {error && (
              <li className="px-4 py-4 text-[13px] text-red-700" role="alert">
                <p>{error}</p>
                {onRetry && <button type="button" onClick={onRetry} className="mt-2 font-semibold underline">Retry</button>}
              </li>
            )}
            {loading && list.length === 0 && <li className="px-4 py-10 text-center text-[13px] text-stone-500" role="status">Loading notifications…</li>}
            {!loading && !error && list.length === 0 && <li className="px-4 py-10 text-center text-[13px] text-stone-500">{emptyText}</li>}
            {list.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => { onRead?.(n.id); setOpen(false); if (n.to) navigate(n.to); }}
                  className="flex w-full gap-3 rounded-lg px-3 py-3 text-left transition-colors hover:bg-stone-100"
                >
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-brand"}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[14px] ${n.read ? "text-stone-600" : "font-medium text-ink"}`}>{n.title}</span>
                    {n.body && <span className="mt-0.5 block truncate text-[13px] text-stone-500">{n.body}</span>}
                    {n.createdAt && <span className="mt-1 block text-[12px] text-stone-500">{relativeTime(n.createdAt)}</span>}
                  </span>
                </button>
              </li>
            ))}
            {loading && list.length > 0 && <li className="px-4 py-3 text-center text-[12px] text-stone-500" role="status">Refreshing…</li>}
            {hasMore && !error && (
              <li className="px-3 py-2 text-center">
                <button type="button" onClick={onLoadMore} disabled={loadingMore} className="text-[13px] font-medium text-ink underline underline-offset-4 disabled:opacity-50">
                  {loadingMore ? "Loading…" : "Load more"}
                </button>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

/** user: { name, email, photo }, links: [{ icon, label, to }]. In a company's workspace the header names the `company` ({ name, logo }) and the open menu the person. */
export function UserMenu({ user, company, links = [], onLogout, tone }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const navigate = useNavigate();
  const go = (to) => { setOpen(false); navigate(to); };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Account menu"
        aria-expanded={open}
        className={`touch relative flex items-center gap-2 rounded-xl p-1 transition-colors hover:bg-stone-100 sm:pr-2 ${open ? "bg-stone-100" : ""}`}
      >
        {company ? <Avatar name={company.name} logo={company.logo} size={32} tone="dark" /> : <Avatar name={user.name} photo={user.photo} size={32} tone={tone} />}
        <span className="hidden max-w-[200px] truncate text-[14px] font-medium text-ink sm:block">{company ? company.name : user.name.split(" ")[0]}</span>
        <ChevronDown size={16} aria-hidden className={`hidden shrink-0 text-stone-500 transition-transform duration-150 sm:block ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="animate-fade-in-up absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-float">
          <div className="flex items-center gap-3 border-b border-[var(--line)] p-4">
            <Avatar name={user.name} photo={user.photo} size={40} tone={tone} />
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold text-ink">{user.name}</p>
              <p className="truncate text-[12px] text-stone-500">{user.email}</p>
            </div>
          </div>
          {links.length > 0 && (
            <div className="p-1.5">
              {links.map((l) => (
                <MenuItem key={l.to} icon={l.icon} label={l.label} onClick={() => go(l.to)} />
              ))}
            </div>
          )}
          <div className="border-t border-[var(--line)] p-1.5">
            <MenuItem icon={LogOut} label="Log out" danger onClick={onLogout} />
          </div>
        </div>
      )}
    </div>
  );
}

function MenuItem({ icon: Icon, label, onClick, danger }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[14px] font-medium transition-colors ${
        danger ? "text-red-700 hover:bg-red-50" : "text-stone-700 hover:bg-stone-100 hover:text-ink"
      }`}
    >
      <Icon size={16} /> {label}
    </button>
  );
}
