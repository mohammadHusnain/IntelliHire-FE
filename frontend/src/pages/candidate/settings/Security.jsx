import PasswordPanel from "@/components/app/PasswordPanel";
import { Panel } from "@/components/app/SettingsLayout";
import { USE_MOCK_API } from "@/config/env";
import { useLogout } from "@/hooks/useLogout";

function deviceLabel() {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Linux/.test(ua) ? "Linux" : "your device";
  return `${browser} on ${os}`;
}

export default function Security() {
  const logout = useLogout();
  return (
    <>
      <PasswordPanel />
      <Panel title="Sign out" hint={USE_MOCK_API ? `You are signed in on this device: ${deviceLabel()}.` : "Changing your password above signs you out on every device."}>
        <button type="button" onClick={logout} className="btn-secondary">Sign out of this device</button>
      </Panel>
    </>
  );
}
