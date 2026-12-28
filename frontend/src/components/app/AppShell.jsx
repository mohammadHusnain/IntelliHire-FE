import { Suspense, useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { ChevronRight, Menu, Search, X } from "lucide-react";
import ScreenGuard from "./ScreenGuard";
import { Sidebar } from "./shell/Sidebar";

/** Stands in for a screen while its code arrives. Usually it is there already and this is never seen. */
function ScreenWait() {
  return (
    <div role="status" className="screen-wait space-y-5">
      <span className="sr-only">Loading</span>
      <div className="h-8 w-56 rounded-lg bg-stone-200/70" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((n) => <div key={n} className="h-28 rounded-2xl bg-stone-200/50" />)}
      </div>
      <div className="h-72 rounded-2xl bg-stone-200/40" />
    </div>
  );
}

/**
 * Portal chrome shared by every signed-in workspace: sidebar (drawer below lg), sticky top bar
 * with breadcrumbs, Ctrl/Cmd+K palette and header actions. Each workspace passes its own content.
 */
export default function AppShell({
  homeTo,
  brand,
  brandTag,
  dark = false,
  nav,
  navLabel = "Primary",
  pageMeta = [],
  renderSidebarTop,
  renderSidebarBottom,
  headerActions,
  renderPalette,
  banner,
}) {
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const meta = pageMeta.find((m) => (typeof m.match === "function" ? m.match(pathname) : pathname.startsWith(m.match)));

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  useEffect(() => {
    if (!renderPalette) return;
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [renderPalette]);

  useEffect(() => {
    if (!drawer) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawer]);

  const sidebarProps = { homeTo, brand, brandTag, dark, nav, navLabel, renderTop: renderSidebarTop, renderBottom: renderSidebarBottom };

  return (
    <div className="min-h-dvh bg-[var(--page)] font-sans text-stone-700 antialiased print:bg-white">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 border-r border-[var(--side-line)] bg-[var(--side)] lg:block print:!hidden">
        <Sidebar pathname={pathname} {...sidebarProps} />
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-[90] lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button type="button" aria-label="Close menu" onClick={() => setDrawer(false)} className="animate-backdrop-in absolute inset-0 bg-ink/40" />
          <div className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] bg-[var(--side)] shadow-float" style={{ animation: "slideInLeft 180ms var(--ease-premium)" }}>
            <button
              type="button"
              onClick={() => setDrawer(false)}
              aria-label="Close menu"
              className="icon-btn absolute right-3 top-3.5 z-10 flex h-9 w-9 items-center justify-center rounded-xl text-[var(--side-quiet)] hover:bg-[var(--side-hover)] hover:text-[var(--side-strong)]"
            >
              <X size={18} />
            </button>
            <Sidebar pathname={pathname} onNavigate={() => setDrawer(false)} {...sidebarProps} />
          </div>
        </div>
      )}

      <div className="lg:pl-60 print:!pl-0">
        <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--page)] print:hidden">
          {banner}
          <div className="mx-auto flex h-16 max-w-[var(--content)] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label="Open menu"
              className="touch icon-btn relative -ml-1 flex h-10 w-10 items-center justify-center rounded-xl text-ink hover:bg-stone-100 lg:hidden"
            >
              <Menu size={20} />
            </button>

            <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-[14px] sm:flex">
              <Link to={homeTo} className="text-stone-500 transition-colors hover:text-ink">
                Home
              </Link>
              {meta?.parent && (
                <>
                  <ChevronRight size={14} aria-hidden="true" className="text-stone-400" />
                  <Link to={meta.parent.to} className="text-stone-500 transition-colors hover:text-ink">
                    {meta.parent.label}
                  </Link>
                </>
              )}
              {meta && (
                <>
                  <ChevronRight size={14} aria-hidden="true" className="text-stone-400" />
                  <span className="truncate font-medium text-ink">{meta.title}</span>
                </>
              )}
            </nav>
            <span className="truncate text-[15px] font-semibold text-ink sm:hidden">{meta?.title}</span>

            <div className="ml-auto flex items-center gap-1.5">
              {renderPalette && (
                <>
                  <button
                    type="button"
                    onClick={() => setPalette(true)}
                    className="hidden h-10 w-60 items-center gap-2 rounded-xl border border-[#D6D3D1] bg-white px-3 text-[14px] text-stone-500 transition-colors hover:border-[#A8A29E] md:flex"
                  >
                    <Search size={16} />
                    <span className="flex-1 text-left">Search or jump to…</span>
                    <kbd className="font-sans text-[12px] text-stone-500">Ctrl K</kbd>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPalette(true)}
                    aria-label="Search"
                    className="touch icon-btn relative flex h-10 w-10 items-center justify-center rounded-xl text-stone-600 hover:bg-stone-100 md:hidden"
                  >
                    <Search size={18} />
                  </button>
                </>
              )}
              {headerActions}
            </div>
          </div>
        </header>

        <main key={pathname} className="mx-auto max-w-[var(--content)] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
          {/* The click is answered at once: the frame stays and only this part waits for a screen that is still on its way. */}
          <Suspense fallback={<ScreenWait />}>
            <ScreenGuard><Outlet /></ScreenGuard>
          </Suspense>
        </main>
      </div>

      {palette && renderPalette?.(() => setPalette(false))}
    </div>
  );
}
