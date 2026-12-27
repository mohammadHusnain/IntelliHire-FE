import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { api } from "@/api/client";
import { mockInterviewApi } from "@/api/mockInterviewApi";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { USE_MOCK_API } from "@/config/env";
import { useRemote } from "@/hooks/useRemote";
import { downloadFile } from "@/lib/csv";
import { useCandidateActions, useCandidateRecord } from "@/store/candidateStore";
import { toast } from "@/store/toastStore";
import { Panel } from "@/components/app/SettingsLayout";

/** Everything the server holds for this candidate, as one JSON document (files are not included). */
async function serverExport() {
  const all = async (path) => (await api.get(`${path}${path.includes("?") ? "&" : "?"}page_size=100`)).results;
  const [me, profile, education, experience, applications, practice, communities, notifications] = await Promise.all([
    api.get("/auth/me/"), api.get("/auth/profile/"), api.get("/auth/profile/education/"), api.get("/auth/profile/experience/"),
    all("/candidate/applications/"), all("/mock-interviews/"), api.get("/candidate/communities/mine/"), api.get("/notifications/preferences/"),
  ]);
  const interviews = await Promise.all(practice.map((row) => api.get(`/mock-interviews/${encodeURIComponent(row.id)}/`)));
  return {
    exported_at: new Date().toISOString(),
    account: me, profile, education, experience, applications,
    practice_interviews: interviews, communities: communities.results || communities, notification_preferences: notifications,
  };
}

export default function YourData() {
  const { profile, prefs, sessions, memberships } = useCandidateRecord();
  const { resetPractice } = useCandidateActions();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState("");
  const [version, setVersion] = useState(0);
  // How many practice interviews the server holds (the demo build counts its local ones).
  const practice = useRemote((o) => (USE_MOCK_API ? Promise.resolve(null) : mockInterviewApi.list({}, o)), [version]);
  const count = USE_MOCK_API ? sessions.length : practice.data?.count || 0;

  const exportData = async () => {
    const name = `intellihire-data-${new Date().toISOString().slice(0, 10)}.json`;
    if (USE_MOCK_API) {
      const payload = { exportedAt: new Date().toISOString(), profile: { ...profile, photo: profile.photo ? "[image omitted]" : null }, preferences: prefs, memberships, interviews: sessions };
      downloadFile(name, JSON.stringify(payload, null, 2), "application/json");
      toast({ title: "Data exported", message: `${sessions.length} interviews and your profile saved to ${name}.` });
      return;
    }
    setBusy("export");
    try {
      const payload = await serverExport();
      downloadFile(name, JSON.stringify(payload, null, 2), "application/json");
      toast({ title: "Data exported", message: `${payload.practice_interviews.length} practice interviews, ${payload.applications.length} applications and your profile saved to ${name}.` });
    } catch (problem) {
      toast({ type: "error", title: "Export failed", message: problem.message });
    } finally {
      setBusy("");
    }
  };

  const reset = async () => {
    if (USE_MOCK_API) {
      resetPractice();
      setConfirming(false);
      toast({ type: "info", title: "Practice history cleared", message: "Your profile and settings were kept." });
      return;
    }
    setBusy("reset");
    try {
      const { deleted } = await mockInterviewApi.clearAll();
      resetPractice();
      setConfirming(false);
      setVersion((v) => v + 1);
      toast({ type: "info", title: "Practice history cleared", message: `${deleted} practice interview${deleted === 1 ? " was" : "s were"} deleted for good. Your profile and settings were kept.` });
    } catch (problem) {
      toast({ type: "error", title: "Could not clear the history", message: problem.message });
    } finally {
      setBusy("");
    }
  };

  return (
    <>
      <Panel title="Export your data" hint="One JSON file, without uploaded files.">
        <p className="mb-5 max-w-[60ch] text-[14px] leading-6 text-stone-700">
          {USE_MOCK_API
            ? `${sessions.length} interviews, ${Object.keys(memberships).length} community memberships and your full profile.`
            : "Your account, profile, applications, every practice interview with its transcript and feedback, and your communities."}
        </p>
        <button type="button" onClick={exportData} disabled={busy === "export"} className="btn-secondary">
          {busy === "export" ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Download JSON
        </button>
      </Panel>
      <Panel title="Reset practice history" hint="Deletes every practice interview and its report. Your profile and settings stay.">
        <button type="button" onClick={() => setConfirming(true)} disabled={!count} className="btn-danger">Reset history</button>
        {!count && <p className="mt-3 text-[13px] text-stone-500">There is nothing to delete.</p>}
      </Panel>
      <ConfirmDialog
        open={confirming}
        title="Delete all practice interviews?"
        message={`This permanently deletes ${count} practice interview${count === 1 ? "" : "s"}, with their transcripts and feedback. It can't be undone, and it does not give back today's practice allowance.`}
        confirmLabel="Delete all interviews"
        danger
        busy={busy === "reset"}
        onConfirm={reset}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}
