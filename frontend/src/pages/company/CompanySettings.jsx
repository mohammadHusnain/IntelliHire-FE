import { useState } from "react";
import { SettingsLayout } from "@/components/app/SettingsLayout";
import { USE_MOCK_API } from "@/config/env";
import { isCompanyAdmin } from "@/lib/companyMap";
import { useAuthStore } from "@/store/authStore";
import { useCompanyRecord } from "@/store/companyStore";
import Notifications from "./settings/Notifications";
import Profile from "./settings/Profile";
import Security from "./settings/Security";
import YourData from "./settings/YourData";

const SECTIONS = [
  { id: "company", label: "Company", Section: Profile },
  { id: "notifications", label: "Notifications", Section: Notifications },
  { id: "security", label: "Security", Section: Security },
  { id: "data", label: "Your data", Section: YourData, adminOnly: true },
];

export default function CompanySettings() {
  const record = useCompanyRecord();
  const account = useAuthStore((s) => s.user);
  const canEdit = USE_MOCK_API || isCompanyAdmin(account);
  const [open, setOpen] = useState("company");
  const [saved, setSaved] = useState(0);
  // Held here, so looking at another section does not lose what was typed.
  const [draft, setDraft] = useState(() => ({ ...record.profile }));
  const { Section } = SECTIONS.find((s) => s.id === open);
  const go = (id) => {
    setOpen(id);
    setSaved(0);
  };

  return (
    <SettingsLayout subtitle="Your public profile, notifications and account." sections={SECTIONS.filter((s) => !s.adminOnly || canEdit)} open={open} onOpen={go}>
      <Section canEdit={canEdit} draft={draft} setDraft={setDraft} saved={saved} onSaved={() => setSaved((n) => n + 1)} />
    </SettingsLayout>
  );
}
