import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Panel } from "@/components/app/SettingsLayout";
import { companyApi } from "@/api/companyApi";
import { USE_MOCK_API } from "@/config/env";
import { downloadFile } from "@/lib/csv";
import { saveBlob } from "@/lib/download";
import { useCompanyRecord } from "@/store/companyStore";
import { toast } from "@/store/toastStore";

/** The export comes from the server (GET /company/export/, company admins only); the demo build writes its own. */
export default function YourData() {
  const record = useCompanyRecord();
  const [busy, setBusy] = useState(false);

  const exportData = async () => {
    if (USE_MOCK_API) {
      const payload = { exportedAt: new Date().toISOString(), company: record.profile, jobs: record.jobs, applicants: record.applicants, team: record.team };
      const name = `${record.profile.companyName.toLowerCase().replace(/\s+/g, "-")}-data-${new Date().toISOString().slice(0, 10)}.json`;
      downloadFile(name, JSON.stringify(payload, null, 2), "application/json");
      toast({ title: "Data exported", message: `${record.jobs.length} roles and ${record.applicants.length} applicants saved to ${name}.` });
      return;
    }
    setBusy(true);
    try {
      const file = await companyApi.exportData();
      saveBlob(file.blob, file.filename || "intellihire-company-export.json");
      toast({ title: "Data exported", message: "Your profile, team, roles, applications and communities were saved as JSON." });
    } catch (error) {
      toast({ type: "error", title: "Export failed", message: error.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Panel title="Export your data" hint="One JSON file, without uploaded files.">
        <p className="mb-5 max-w-[60ch] text-[14px] leading-6 text-stone-700">
          {USE_MOCK_API
            ? `${record.jobs.length} roles, ${record.applicants.length} applicants and ${record.team.length} team members.`
            : "Your company profile, team and invitations, every role with its form, every application with its answers, history and notes, and your communities. CV files are listed by name, not included."}
        </p>
        <button type="button" onClick={exportData} disabled={busy} className="btn-secondary">{busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Download JSON</button>
      </Panel>
      <Panel title="Close the company account">
        <p className="max-w-[60ch] text-[14px] leading-6 text-stone-700">You can't delete your company account here. Contact support and an administrator can suspend or remove it.</p>
      </Panel>
    </>
  );
}
