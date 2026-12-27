import { useState } from "react";
import { PageHeader } from "@/components/app/primitives";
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
    <div>
      <PageHeader title="Settings" subtitle="Switches are saved the moment you change them." />
      <div className="grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8">
        <nav aria-label="Settings sections" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <ul className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
            {SECTIONS.map((s) => (
              <li key={s.id} className="shrink-0">
                <button type="button" onClick={() => go(s.id)} aria-current={open === s.id ? "page" : undefined}
                  className={`flex h-11 w-full items-center whitespace-nowrap rounded-xl px-3 text-left text-[14px] font-medium transition-colors focus-visible:!outline-offset-[-2px] lg:h-10 ${open === s.id ? "bg-stone-100 text-ink" : "text-stone-600 hover:text-ink"}`}>
                  {s.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 space-y-6"><Section saved={saved} save={save} onSaved={onSaved} /></div>
      </div>
    </div>
  );
}
