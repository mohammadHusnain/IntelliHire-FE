import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import AuthField from "@/components/shared/AuthField";
import { USE_MOCK_API } from "@/config/env";
import { useLogout } from "@/hooks/useLogout";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";
import { Panel } from "./parts";

const FIELDS = [["current", "Current password", "current-password"], ["next", "New password", "new-password"], ["confirm", "Confirm new password", "new-password"]];

function deviceLabel() {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Linux/.test(ua) ? "Linux" : "your device";
  return `${browser} on ${os}`;
}

export default function Security() {
  const navigate = useNavigate();
  const logout = useLogout();
  const changePasswordAction = useAuthStore((s) => s.changePassword);
  const [pwd, setPwd] = useState({ current: "", next: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const changePassword = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!pwd.current) errs.current = "Enter your current password";
    if (pwd.next.length < 8) errs.next = "Use at least 8 characters";
    else if (pwd.next === pwd.current) errs.next = "Choose a different password";
    if (pwd.confirm !== pwd.next) errs.confirm = "Passwords do not match";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (busy) return;
    setBusy(true);
    const result = await changePasswordAction({ current: pwd.current, next: pwd.next });
    setBusy(false);
    if (result.success) {
      // The server ends every session of this account on a password change, and the store has already
      // signed this browser out, so continue at the login page.
      navigate("/login", { replace: true });
      return;
    }
    const fields = result.fieldErrors || {};
    if (fields.old_password || fields.new_password) {
      setErrors({ current: fields.old_password?.[0] || "", next: fields.new_password?.[0] || "" });
      return;
    }
    toast({ type: "error", title: "Password not changed", message: result.error });
  };

  return (
    <>
      <Panel title="Change password" hint="At least 8 characters, different from your current one.">
        <form onSubmit={changePassword} noValidate className="max-w-md space-y-5">
          {FIELDS.map(([key, label, autoComplete]) => (
            <AuthField key={key} label={label} type="password" autoComplete={autoComplete} value={pwd[key]} error={errors[key]}
              onChange={(e) => {
                setPwd((x) => ({ ...x, [key]: e.target.value }));
                setErrors((er) => ({ ...er, [key]: "" }));
              }} />
          ))}
          <button type="submit" disabled={busy} className="btn-primary">{busy ? <><Loader2 size={16} className="animate-spin" /> Updating…</> : "Update password"}</button>
        </form>
      </Panel>
      <Panel title="Sign out" hint={USE_MOCK_API ? `You are signed in on this device: ${deviceLabel()}.` : "Changing your password above signs you out on every device."}>
        <button type="button" onClick={logout} className="btn-secondary">Sign out of this device</button>
      </Panel>
    </>
  );
}
