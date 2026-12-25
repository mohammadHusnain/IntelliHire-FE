import { Fragment, lazy, Suspense, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import BrandLogo from "@/components/shared/BrandLogo";
import LiquidDrop from "@/components/shared/LiquidDrop";
import { ROUTES } from "@/config/routes";
import useMedia from "@/hooks/useMedia";
import "@/components/landing/landing.css";
import "@/components/auth/auth.css";

const AuthFigure = lazy(() => import("@/components/auth/AuthFigure"));
const AuthStory = lazy(() => import("@/components/auth/AuthStory"));

const TABS = [["login", ROUTES.LOGIN, "Log in"], ["register", ROUTES.REGISTER, "Create account"]];
const FIELDS = ".field, .auth-search, .auth-drop";

/** From login to registration and back. The thumb slides over from the page one comes from, which the link carries along. */
function Switch({ tab }) {
  const from = useLocation().state?.slide;
  return (
    <nav aria-label="Log in or create an account" className="auth-switch mb-10" data-tab={tab} data-from={from}>
      {TABS.map(([key, to, label]) => <Link key={key} to={to} state={{ slide: tab }} aria-current={key === tab ? "page" : undefined}>{label}</Link>)}
    </nav>
  );
}

/** The form's column. A drop of ink runs beside it to the field one is in. */
function Form({ children }) {
  const [field, setField] = useState(null);
  const beside = (column) => {
    if (!field?.isConnected) return null;
    const [a, b] = [column, field].map((el) => el.getBoundingClientRect());
    return [-12, b.top - a.top + b.height / 2];
  };
  return (
    <main
      className="auth-form relative mx-auto w-full max-w-[30rem] flex-1 pb-16 pt-6 sm:pt-[min(6vh,4rem)]"
      onFocus={(e) => setField(e.target.matches(FIELDS) ? e.target : null)}
      onBlur={() => setField(null)}
    >
      {children}
      <LiquidDrop at={field} place={beside} r={5} />
    </main>
  );
}

/** Its words rise one after another, wherever the lines break. */
function Headline({ text }) {
  const words = text.split(" ");
  return (
    <h2 className="auth-headline">
      {words.map((word, n) => (
        <Fragment key={n}>{n > 0 && " "}<span className="auth-mask"><span className="lp-word" style={{ "--i": n }}>{word}</span></span></Fragment>
      ))}
      <span aria-hidden className="lp-dot" style={{ "--i": words.length }} />
    </h2>
  );
}

/**
 * Shell of every sign-in page: the form on the left, and on wide screens a piece of the product on the right.
 * `tab` shows the switch between login and registration. `story` plays the points one by one; otherwise `figure` goes to AuthFigure.
 */
export default function AuthLayout({ children, tab, headline, points = [], story = false, figure }) {
  const wide = useMedia("(min-width: 1024px)");
  const still = (picture) => (
    <>
      <div className="auth-figure">{picture}</div>
      {points.length > 0 && <ul className="auth-points">{points.map((point) => <li key={point}>{point}</li>)}</ul>}
    </>
  );
  return (
    <div className="landing-theme auth auth-page min-h-dvh antialiased selection:bg-brand/25 selection:text-ink">
      <div className="flex min-h-dvh min-w-0 flex-col px-5 sm:px-8 lg:px-12">
        <header className="flex h-[72px] items-center justify-between gap-4 sm:h-[88px]">
          <BrandLogo />
          <Link to={ROUTES.HOME} className="lp-underline py-2 text-[15px]">Back to site</Link>
        </header>

        <Form>
          {tab && <Switch tab={tab} />}
          {children}
        </Form>

        <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 pb-6 text-[14px] text-[var(--grey-500)]">
          <span>© {new Date().getFullYear()} IntelliHire</span>
          <span>AI assists. People decide.</span>
        </footer>
      </div>

      <aside className="auth-side">
        <div className="auth-panel">
          <Headline key={headline} text={headline} />
          {wide && story
            ? <Suspense fallback={still()}><AuthStory points={points} /></Suspense>
            : still(wide && <Suspense fallback={null}><AuthFigure {...figure} /></Suspense>)}
        </div>
      </aside>
    </div>
  );
}
