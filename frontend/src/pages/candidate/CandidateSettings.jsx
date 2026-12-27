import { useState } from "react";
import { SettingsLayout } from "@/components/app/SettingsLayout";
import { USE_MOCK_API } from "@/config/env";
import { useCandidateActions } from "@/store/candidateStore";
import Account from "./settings/Account";
import InterviewDefaults from "./settings/InterviewDefaults";
import Notifications from "./settings/Notifications";
import Privacy from "./settings/Privacy";
import Security from "./settings/Security";
import YourData from "./settings/YourData";

// Every practice interview is a 3-minute call set up from its own short form, so there are no interview defaults
// to keep in the real build (that section only drives the demo's local practice).
const SECTIONS = [
  { id: "account", label: "Account", Section: Account },
  { id: "interview", label: "Interview defaults", Section: InterviewDefaults, demoOnly: true },
  { id: "notifications", label: "Notifications", Section: Notifications },
  { id: "privacy", label: "Privacy", Section: Privacy },
  { id: "security", label: "Security", Section: Security },
  { id: "data", label: "Your data", Section: YourData },
].filter((s) => USE_MOCK_API || !s.demoOnly);

export default function CandidateSettings() {
  const { updatePrefs } = useCandidateActions();
  const [open, setOpen] = useState("account");
  const [saved, setSaved] = useState(0);
  const { Section } = SECTIONS.find((s) => s.id === open);
  const onSaved = () => setSaved((n) => n + 1);
  const save = (section, changes) => {
    updatePrefs(section, changes);
    onSaved();
  };
  const go = (id) => {
    setOpen(id);
    setSaved(0);
  };

  return (
    <SettingsLayout subtitle="Switches are saved the moment you change them." sections={SECTIONS} open={open} onOpen={go}>
      <Section saved={saved} save={save} onSaved={onSaved} />
    </SettingsLayout>
  );
}
