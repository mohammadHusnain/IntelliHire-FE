import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";
import AuthField from "./AuthField";
import { useAuthStore } from "@/store/authStore";

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordModal({ open, onClose, initialEmail = "" }) {
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const [opener] = useState(() => document.activeElement);
  const dialog = useRef(null);
  const forgotPassword = useAuthStore((s) => s.forgotPassword);

  // While the window is open the keyboard stays in it; afterwards it is back where it was.
  useEffect(() => {
    if (!open) return;
    const page = document.getElementById("root");
    page?.setAttribute("inert", "");
    dialog.current.querySelector("input").focus();
    return () => {
      page?.removeAttribute("inert");
      opener?.focus?.();
    };
  }, [open, opener]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    if (loading) return;
    const address = email.trim();
    if (!EMAIL_RX.test(address)) return setError("Enter a valid email address");
    setError("");
    setLoading(true);
    // The server answers the same way for every address, so the confirmation never reveals who has an account.
    const result = await forgotPassword(address);
    setLoading(false);
    if (result.success) setSentTo(address);
    else setError(result.error || "Something went wrong. Try again.");
  };

  return createPortal(
    <div ref={dialog} className="landing-theme auth fixed inset-0 z-[100] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="forgot-title">
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onClose}
        className="animate-backdrop-in absolute inset-0 bg-ink/50"
      />
      <div className="animate-modal-in relative w-full max-w-[440px] rounded-2xl bg-white p-6 sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="icon-btn absolute right-3 top-3 flex items-center justify-center rounded-full"
        >
          <X size={20} strokeWidth={1.75} />
        </button>

        {sentTo ? (
          <div role="status">
            <h2 id="forgot-title" className="display pr-10">Check your inbox</h2>
            <p className="auth-lead">
              If an account exists for <span className="break-words font-medium text-ink">{sentTo}</span>, a reset link is on its way.
            </p>
            <button type="button" autoFocus onClick={onClose} className="btn-primary mt-7 w-full">
              Back to log in
            </button>
          </div>
        ) : (
          <>
            <h2 id="forgot-title" className="display pr-10">Reset your password</h2>
            <p className="auth-lead">
              Enter the email you signed up with and we will send you a reset link.
            </p>
            <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
              <AuthField
                label="Email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={error}
              />
              <button type="submit" disabled={loading} className="btn-primary w-full">
                {loading ? <><Loader2 size={18} aria-hidden className="animate-spin" /> Sending link…</> : "Send reset link"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
