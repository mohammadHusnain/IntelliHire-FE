import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import BrandLogo from "@/components/shared/BrandLogo";
import AnimatedUnderline from "@/components/landing/motion/AnimatedUnderline";
import useHeaderState from "@/hooks/useHeaderState";
import useSectionNav from "@/hooks/useSectionNav";
import { lockScroll } from "@/lib/scrollLock";
import { useAuthStore } from "@/store/authStore";
import { ROLE_DASHBOARDS } from "@/config/routes";
import "@/components/landing/landing.css";

const NAV_LINKS = [
  { id: "roles", label: "Roles" },
  { id: "platform", label: "Platform" },
  { id: "report", label: "Report" },
  { id: "how-it-works", label: "How it works" },
  { id: "faq", label: "FAQ" },
];

/**
 * Header of the public pages. `floating` is the landing page's version: past the hero the links fold into a menu,
 * scrolling down hides it and scrolling up brings it back.
 */
export default function PublicNavbar({ floating = false }) {
  const goTo = useSectionNav();
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const headerRef = useRef(null);
  const toggleRef = useRef(null);
  const { atTop, compact, hidden, dark } = useHeaderState(headerRef, floating);
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const dashboard = isAuthenticated && user ? ROLE_DASHBOARDS[user.role] : null;
  const folded = compact || open;
  const onDark = dark && !open;

  useEffect(() => {
    if (!open) return;
    const unlock = lockScroll();
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const go = (id) => {
    if (!open) return goTo(id);
    setOpen(false);
    // Wait for the scroll lock to be released, or the scroll is swallowed.
    setTimeout(() => goTo(id), 30);
  };

  const onBlur = (e) => {
    const inside = headerRef.current?.contains(e.relatedTarget);
    if (!inside) setFocused(false);
    if (open && e.relatedTarget && !inside) setOpen(false);
  };

  return (
    <header
      ref={headerRef}
      onFocus={(e) => setFocused(e.target.matches(":focus-visible"))}
      onBlur={onBlur}
      data-floating={floating}
      data-hidden={hidden && !open && !focused}
      data-dark={onDark}
      data-solid={!atTop || open}
      className="landing-theme lp-header fixed inset-x-0 top-0 z-50"
    >
      <div className="lp-bar relative z-10">
        <div className="lp-container grid h-[72px] grid-cols-[1fr_auto] items-center gap-4 lg:grid-cols-[1fr_auto_1fr]">
          <BrandLogo size="sm" tone={onDark ? "light" : "dark"} className="justify-self-start" />

          <nav className="lp-nav hidden items-center gap-8 lg:flex" data-folded={folded} aria-label="Primary">
            {NAV_LINKS.map((l) => (
              <button key={l.id} type="button" onClick={() => go(l.id)} className="lp-nav-link py-2">
                {l.label}
              </button>
            ))}
          </nav>

          <div className="lp-actions col-start-2 flex items-center justify-self-end lg:col-start-3" data-folded={folded}>
            {dashboard ? (
              <AnimatedUnderline to={dashboard} className="lp-nav-link whitespace-nowrap py-1">
                Dashboard
              </AnimatedUnderline>
            ) : (
              <>
                <Link to="/login" className="lp-nav-link hidden whitespace-nowrap py-2 sm:inline-flex">
                  Log in
                </Link>
                <AnimatedUnderline to="/register" className="lp-nav-link whitespace-nowrap py-1">
                  Get started
                </AnimatedUnderline>
              </>
            )}
            <button
              ref={toggleRef}
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls="public-menu"
              className={`lp-menu-toggle lp-nav-link h-11 text-right ${floating || open ? "" : "lg:hidden"}`}
            >
              {open ? "Close" : "Menu"}
            </button>
          </div>
        </div>
      </div>

      {open && (
        <>
          <div id="public-menu" className="lp-menu relative max-h-[calc(100dvh-72px)] min-h-[calc(100dvh-72px)] overflow-y-auto border-b border-[var(--line)] bg-[var(--paper)] lg:min-h-0">
            <nav className="lp-container pb-10 pt-2 lg:pb-14 lg:pt-6" aria-label="Menu">
              {NAV_LINKS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => go(l.id)}
                  className="lp-menu-link flex w-full items-center border-b border-[var(--line)] py-4 text-left lg:py-3"
                >
                  <span>{l.label}</span>
                </button>
              ))}
              <div className="flex items-center gap-8 pt-6">
                {dashboard ? (
                  <AnimatedUnderline to={dashboard} onClick={() => setOpen(false)} className="lp-nav-link min-h-11" style={{ "--underline-offset": "8px" }}>
                    Go to dashboard
                  </AnimatedUnderline>
                ) : (
                  <>
                    <AnimatedUnderline to="/register" onClick={() => setOpen(false)} className="lp-nav-link min-h-11" style={{ "--underline-offset": "8px" }}>
                      Get started
                    </AnimatedUnderline>
                    <Link to="/login" onClick={() => setOpen(false)} className="lp-nav-link inline-flex min-h-11 items-center">
                      Log in
                    </Link>
                  </>
                )}
              </div>
            </nav>
          </div>
          <div aria-hidden onClick={() => setOpen(false)} className="fixed inset-0 -z-10 bg-ink/30" />
        </>
      )}
    </header>
  );
}
