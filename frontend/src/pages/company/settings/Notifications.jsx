import LiveNotificationPreferences from "@/components/app/LiveNotificationPreferences";
import { SettingList, SettingRow } from "@/components/app/primitives";
import { Panel } from "@/components/app/SettingsLayout";
import { USE_MOCK_API } from "@/config/env";
import { useCompanyActions, useCompanyRecord } from "@/store/companyStore";

const LIVE = [{ key: "notifyApplicants", title: "New applicants", description: "Notify your recruiting team when someone applies to one of your roles." }];
const DEMO = [
  { key: "notifyApplicants", title: "New applicants", description: "A notification each time someone applies to one of your roles." },
  { key: "notifyWeekly", title: "Weekly hiring summary", description: "Pipeline movement and new applicants every Monday." },
  { key: "autoAdvance", title: "Auto-advance strong matches", description: "Move candidates scoring 80+ straight to Screened." },
];

export default function Notifications({ saved, onSaved }) {
  const { prefs } = useCompanyRecord();
  const { updatePrefs } = useCompanyActions();
  const save = (changes) => {
    updatePrefs(changes);
    onSaved();
  };
  return (
    <Panel title="Notifications" hint="What we tell you about." saved={saved}>
      {!USE_MOCK_API ? <LiveNotificationPreferences fields={LIVE} /> : (
        <SettingList>
          {DEMO.map((f) => <SettingRow key={f.key} title={f.title} description={f.description} checked={prefs[f.key]} onChange={(v) => save({ [f.key]: v })} />)}
        </SettingList>
      )}
    </Panel>
  );
}
