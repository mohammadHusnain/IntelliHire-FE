import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import BrandLogo from "@/components/shared/BrandLogo";
import { ROUTES } from "@/config/routes";
import useMedia from "@/hooks/useMedia";
import "@/components/landing/landing.css";
import "@/components/auth/auth.css";

const AuthFigure = lazy(() => import("@/components/auth/AuthFigure"));

const TABS = [["login", ROUTES.LOGIN, "Log in"], ["register", ROUTES.REGISTER, "Create account"]];

/**
 * Shell of every sign-in page: the form on the left, and on wide screens a piece of the product on the right.
 * `tab` shows the switch between login and registration; `figure` is passed on to AuthFigure.
 */
export default function AuthLayout({ children, tab, headline, points = [], figure }) {
  const wide = useMedia("(min-width: 1024px)");
  return (
    <div className="landing-theme auth auth-page min-h-dvh antialiased selection:bg-brand/25 selection:text-ink">
      <div className="flex min-h-dvh min-w-0 flex-col px-5 sm:px-8 lg:px-12">
        <header className="flex h-[72px] items-center justify-between gap-4 sm:h-[88px]">
          <BrandLogo />
          <Link to={ROUTES.HOME} className="lp-underline py-2 text-[15px]">Back to site</Link>
        </header>

        <main className="mx-auto w-full max-w-[30rem] flex-1 pb-16 pt-6 sm:pt-[min(6vh,4rem)]">
          {tab && (
            <nav aria-label="Log in or create an account" className="auth-switch mb-10">
              {TABS.map(([key, to, label]) => <Link key={key} to={to} aria-current={key === tab ? "page" : undefined}>{label}</Link>)}
            </nav>
          )}
          {children}
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 pb-6 text-[14px] text-[var(--grey-500)]">
          <span>© {new Date().getFullYear()} IntelliHire</span>
          <span>AI assists. People decide.</span>
        </footer>
      </div>

      <aside className="auth-side">
        <div className="auth-panel">
          <h2 className="auth-headline">{headline}<span aria-hidden className="lp-dot" /></h2>
          <div className="auth-figure">
            {wide && <Suspense fallback={null}><AuthFigure {...figure} /></Suspense>}
          </div>
          {points.length > 0 && <ul className="auth-points">{points.map((point) => <li key={point}>{point}</li>)}</ul>}
        </div>
      </aside>
    </div>
  );
}
