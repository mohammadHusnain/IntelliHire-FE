import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Building2, ChevronDown, ShieldCheck, User } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import AuthNotice from "@/components/auth/AuthNotice";
import AuthLayout from "@/components/layout/AuthLayout";
import AuthField from "@/components/shared/AuthField";
import ForgotPasswordModal from "@/components/shared/ForgotPasswordModal";
import { ROUTES } from "@/config/routes";
import LiquidWait from "@/components/shared/LiquidWait";
import ResendVerification from "@/components/shared/ResendVerification";
import { USE_MOCK_API } from "@/config/env";
import { useCountdown } from "@/hooks/useCountdown";
import { useAuthStore } from "@/store/authStore";

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ROLE_META = {
  candidate: { label: "Candidate", icon: User },
  company: { label: "Company", icon: Building2 },
  admin: { label: "Admin", icon: ShieldCheck },
};

// Shown above the form when the user lands here without clicking "log out".
const NOTICES = {
  expired: "Your session expired. Please log in again.",
  suspended: "Your account has been suspended.",
  deactivated: "Your access to this company has been turned off. Contact your company admin.",
  "password-changed": "Password updated. Log in with your new password.",
  "password-reset": "Password updated. Log in with your new password.",
};

const validateEmail = (v) => (!v ? "Email is required" : !EMAIL_RX.test(v) ? "Enter a valid email address" : "");
// The server owns the password rules; at login only "not empty" is checked.
const validatePassword = (v) => (!v ? "Password is required" : "");

export default function LoginPage() {
  const { login, isLoading } = useAuth();
  const location = useLocation();
  const notice = useAuthStore((s) => s.notice);
  const clearNotice = useAuthStore((s) => s.clearNotice);
  const justRegistered = !!location.state?.registered;
  const justResubmitted = !!location.state?.resubmitted;
  const justJoined = !!location.state?.invited; // accepted a staff invitation: the account is already active

  const [email, setEmail] = useState(justRegistered || justJoined || justResubmitted ? location.state?.email || "" : "");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [authError, setAuthError] = useState("");
  const [unverified, setUnverified] = useState(false);
  const [rejected, setRejected] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [throttleLeft, startThrottle] = useCountdown();
  const formRef = useRef(null);
  const submitting = useRef(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [showDemo, setShowDemo] = useState(false);
  const [showForgot, setShowForgot] = useState(false);

  // The demo accounts (and their passwords) are only loaded in demo mode; a real build never contains them.
  useEffect(() => {
    if (import.meta.env.VITE_USE_MOCK_API !== "true") return; // literal check: removed from real builds
    import("@/api/mock/credentials").then((m) => setDemoAccounts(m.DEMO_ACCOUNTS));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (submitting.current || throttleLeft > 0) return;
    const next = { email: validateEmail(email), password: validatePassword(password) };
    setErrors(next);
    setAuthError("");
    setUnverified(false);
    setRejected(false);
    if (next.email || next.password) {
      requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }
    submitting.current = true;
    clearNotice();
    try {
      const result = await login(email.trim(), password);
      if (!result.success) {
        setAuthError(result.error || "Invalid email or password.");
        setUnverified(result.code === "pending_verification");
        setRejected(result.code === "rejected");
        if (result.retryAfterSeconds) startThrottle(result.retryAfterSeconds);
        setShakeKey((k) => k + 1);
      }
    } finally {
      submitting.current = false;
    }
  };

  const fillDemo = (acc) => {
    setEmail(acc.email);
    setPassword(acc.password);
    setErrors({});
    setAuthError("");
  };

  return (
    <AuthLayout tab="login" story headline="Interviews that find real talent" points={["AI screening and technical interviews", "Clear, explainable candidate reports", "Every final decision stays human"]}>
      <h1 className="display">Welcome back</h1>
      <p className="auth-lead">Log in to continue to your IntelliHire workspace.</p>

      {justRegistered && (
        <AuthNotice tone="success" className="mt-6">
          <strong className="font-medium">Account created.</strong> Open the verification link we emailed to{" "}
          <strong className="break-words font-medium">{location.state?.email || "you"}</strong>, then log in below.
        </AuthNotice>
      )}
      {justResubmitted && (
        <AuthNotice tone="success" className="mt-6">
          <strong className="font-medium">Sent for review again.</strong> We will email you the decision. You can log in once the company is approved.
        </AuthNotice>
      )}
      {justJoined && (
        <AuthNotice tone="success" className="mt-6">
          <strong className="font-medium">You have joined the team.</strong> Log in with the password you just chose.
        </AuthNotice>
      )}
      {notice && NOTICES[notice] && !authError && <AuthNotice className="mt-6">{NOTICES[notice]}</AuthNotice>}
      {authError && (
        <AuthNotice key={shakeKey} tone="error" onDismiss={() => setAuthError("")} className="mt-6 animate-shake">
          <p>{authError}</p>
          {unverified && <ResendVerification email={email.trim()} className="mt-2" />}
          {rejected && !USE_MOCK_API && (
            <Link to={ROUTES.RESUBMIT_COMPANY} className="link-brand mt-2 inline-block">Correct your details and submit again</Link>
          )}
        </AuthNotice>
      )}

      <form ref={formRef} onSubmit={submit} noValidate className="mt-8">
        <AuthField
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => { setEmail(e.target.value); setErrors((er) => ({ ...er, email: "" })); }}
          onBlur={() => email && setErrors((er) => ({ ...er, email: validateEmail(email) }))}
          error={errors.email}
        />
        <AuthField
          className="mt-5"
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => { setPassword(e.target.value); setErrors((er) => ({ ...er, password: "" })); }}
          onBlur={() => password && setErrors((er) => ({ ...er, password: validatePassword(password) }))}
          error={errors.password}
        />
        {/* After the field, so Tab goes from the email straight to the password. */}
        <p className="mt-3 text-right text-[15px]">
          <button type="button" onClick={() => setShowForgot(true)} className="link-brand">Forgot password?</button>
        </p>

        <button type="submit" disabled={isLoading || throttleLeft > 0} className="btn-primary mt-7 w-full">
          {isLoading ? <><LiquidWait /> Logging in…</> : throttleLeft > 0 ? <>Try again in {throttleLeft}s</> : "Log in"}
        </button>
      </form>

      {/* Demo accounts (demo mode only) */}
      {USE_MOCK_API && demoAccounts.length > 0 && (
      <div className="mt-8 overflow-hidden rounded-xl border border-[var(--line-strong)] bg-white">
        <button
          type="button"
          onClick={() => setShowDemo((v) => !v)}
          aria-expanded={showDemo}
          className="flex min-h-12 w-full items-center justify-between px-4 text-left text-[15px] font-medium text-ink"
        >
          Exploring? Use a demo account
          <ChevronDown size={16} className={`transition-transform duration-300 ${showDemo ? "rotate-180" : ""}`} />
        </button>
        <div className="accordion-panel" data-open={showDemo}>
          <div>
            <div className="grid grid-cols-3 gap-2 px-3 pb-3">
              {demoAccounts.map((acc) => {
                const meta = ROLE_META[acc.role] || ROLE_META.candidate;
                const Icon = meta.icon;
                const active = email === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => fillDemo(acc)}
                    tabIndex={showDemo ? 0 : -1}
                    className={`flex flex-col items-center gap-1.5 rounded-lg border px-2 py-3 text-[14px] font-medium text-ink transition-colors ${active ? "border-[var(--orange)] bg-brand-soft" : "border-[var(--line)] hover:border-[var(--grey-500)]"}`}
                  >
                    <Icon size={18} strokeWidth={1.75} aria-hidden />
                    {meta.label}
                  </button>
                );
              })}
            </div>
            <p className="px-4 pb-4 text-[14px]">Fills the form for you. Press Log in to continue.</p>
          </div>
        </div>
      </div>
      )}

      {showForgot && (
        <ForgotPasswordModal open onClose={() => setShowForgot(false)} initialEmail={EMAIL_RX.test(email) ? email : ""} />
      )}
    </AuthLayout>
  );
}
