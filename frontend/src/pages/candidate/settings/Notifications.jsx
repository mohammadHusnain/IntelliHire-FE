import LiveNotificationPreferences from "@/components/app/LiveNotificationPreferences";
import { SettingList, SettingRow } from "@/components/app/primitives";
import { USE_MOCK_API } from "@/config/env";
import { useCandidateRecord } from "@/store/candidateStore";
import { Panel } from "@/components/app/SettingsLayout";

const LIVE = [
  { label: "Email", fields: [{ key: "emailCommunities", title: "Community email updates", description: "Community invitations, decisions and new posts." }] },
  { label: "In the app", fields: [
    { key: "inAppReminders", title: "Interview reminders", description: "A reminder when an invited interview is close to expiring." },
    { key: "inAppCommunities", title: "Community notifications", description: "Invitations, join request decisions and new posts." },
  ] },
];
const DEMO = [
  { label: "Email", fields: [
    { key: "emailReports", title: "Report summaries", description: "A summary each time you finish an interview." },
    { key: "emailWeekly", title: "Weekly progress", description: "Your scores and streak every Monday." },
    { key: "emailCommunities", title: "Community digest", description: "New roles and threads from your communities." },
  ] },
  { label: "In the app", fields: [
    { key: "inAppReports", title: "Reports ready", description: "When a new report is available." },
    { key: "inAppReminders", title: "Practice reminders", description: "A nudge when you're behind on your weekly goal." },
    { key: "inAppCommunities", title: "Community updates", description: "Join request decisions and new roles." },
  ] },
];

export default function Notifications({ saved, save }) {
  const n = useCandidateRecord().prefs.notifications;
  return (
    <Panel title="Notifications" hint="Choose what we tell you about, and where." saved={saved}>
      {!USE_MOCK_API ? <LiveNotificationPreferences sections={LIVE} /> : (
        <div className="space-y-6">
          {DEMO.map((section) => (
            <SettingList key={section.label} label={section.label}>
              {section.fields.map((f) => <SettingRow key={f.key} title={f.title} description={f.description} checked={n[f.key]} onChange={(v) => save("notifications", { [f.key]: v })} />)}
            </SettingList>
          ))}
        </div>
      )}
    </Panel>
  );
}
