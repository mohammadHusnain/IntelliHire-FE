import { useState } from "react";
import { profileApi } from "@/api/profileApi";
import { Notice, SettingList, SettingRow } from "@/components/app/primitives";
import { USE_MOCK_API } from "@/config/env";
import { useCandidateActions, useCandidateRecord } from "@/store/candidateStore";
import { Panel } from "@/components/app/SettingsLayout";

const DEMO = [
  { key: "profileVisible", title: "Visible to companies", description: "Let hiring companies find your profile." },
  { key: "cvVisible", title: "Share my CV", description: "Allow companies you apply to download your CV." },
  { key: "showScores", title: "Show practice scores", description: "Display your best interview score on your profile." },
  { key: "recruiterContact", title: "Recruiter contact", description: "Allow recruiters from your communities to message you." },
];

export default function Privacy({ saved, save, onSaved }) {
  const { profile, prefs } = useCandidateRecord();
  const { updateProfile } = useCandidateActions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  /** Module 12: the only privacy switch the server actually stores (`discoverable`, off by default). */
  const saveDiscoverable = async (value) => {
    setBusy(true);
    setError("");
    try {
      updateProfile({ discoverable: (await profileApi.save({ discoverable: value }, { name: profile.fullName, email: profile.email })).discoverable });
      onSaved();
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Privacy" hint="Control what companies and communities can see." saved={saved}>
      <SettingList>
        <SettingRow
          title="Allow companies to find me for communities"
          description="Companies can then search for you by name, headline, institution, degree or skill when inviting people to a talent community. They never see your email, phone number or CV."
          checked={Boolean(profile.discoverable)}
          onChange={saveDiscoverable}
          disabled={busy}
        />
        {USE_MOCK_API && DEMO.map((f) => <SettingRow key={f.key} title={f.title} description={f.description} checked={prefs.privacy[f.key]} onChange={(v) => save("privacy", { [f.key]: v })} />)}
      </SettingList>
      {error && <Notice tone="danger" className="mt-4">{error}</Notice>}
      {!USE_MOCK_API && <p className="mt-4 text-[13px] leading-5 text-stone-500">This is the only privacy switch the server stores today. It is off until you turn it on.</p>}
    </Panel>
  );
}
