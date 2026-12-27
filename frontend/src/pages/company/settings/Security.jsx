import PasswordPanel from "@/components/app/PasswordPanel";
import { FactList } from "@/components/app/primitives";
import { Panel } from "@/components/app/SettingsLayout";
import { USE_MOCK_API } from "@/config/env";
import { useLogout } from "@/hooks/useLogout";
import { formatDate } from "@/lib/candidateStats";
import { memberRoleLabel } from "@/lib/companyMap";
import { useAuthStore } from "@/store/authStore";
import { useCompanyRecord } from "@/store/companyStore";

export default function Security() {
  const { profile } = useCompanyRecord();
  const account = useAuthStore((s) => s.user);
  const logout = useLogout();
  return (
    <>
      <PasswordPanel />
      <Panel title="Account" hint={USE_MOCK_API ? "Signed in as the company owner." : "Your sign-in and your company."}>
        <FactList items={[
          ["Email", USE_MOCK_API ? profile.email : account?.email],
          ["Account type", "Company"],
          ["Member since", profile.createdAt ? formatDate(profile.createdAt, { day: "numeric", month: "long", year: "numeric" }) : "—"],
          !USE_MOCK_API && ["Your role", memberRoleLabel(account?.memberRole) || "—"],
        ].filter(Boolean)} />
        <button type="button" onClick={logout} className="btn-secondary mt-6">Log out</button>
      </Panel>
    </>
  );
}
