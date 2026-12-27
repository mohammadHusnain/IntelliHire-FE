import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ActionDialog, Card, Drawer, EmptyState, FormField, Notice, PageHeader, Pager, Select } from "@/components/app/primitives";
import { APPLICATION_STATUSES } from "@/lib/applicationMap";
import { validThreshold } from "@/lib/cvMap";
import { ROUTES } from "@/config/routes";
import { useCompanyActions, useCompanyRecord } from "@/store/companyStore";
import { toast } from "@/store/toastStore";
import { ParsedEntries, SkillChips } from "../cvAnalysisParts";
import RankingTable from "./RankingTable";

const STAGE_KEY = { Applied: "submitted", Screened: "under_review", Shortlisted: "shortlisted", Interviewed: "interview", Offer: "selected" };
const list = (...parts) => parts.filter(Boolean).join(", ");

/** The same page on sample data, for the demo build (VITE_USE_MOCK_API=true). Nothing is asked from a server. */
export default function CvAnalysisDemo({ jobId }) {
  const record = useCompanyRecord();
  const { bulkStage } = useCompanyActions();
  const job = record?.jobs.find((item) => item.id === jobId);
  const [threshold, setThreshold] = useState("70");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState(null);
  const [preview, setPreview] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [page, setPage] = useState(1);
  const all = useMemo(() => (record?.applicants || []).filter((item) => item.jobId === jobId).map((item) => ({
    id: item.id,
    full_name: item.name,
    email: item.email,
    status: STAGE_KEY[item.stage] || "under_review",
    submitted_at: new Date(item.appliedAt).toISOString(),
    score: item.cvScore,
    analysis_status: "completed",
    cv_label: item.stage === "Shortlisted" ? "shortlisted" : "meets_threshold",
    demo: item,
  })).sort((a, b) => b.score - a.score).map((item, index) => ({ ...item, rank: index + 1 })), [record?.applicants, jobId]);

  if (!job) return <EmptyState title="Role not found" message="Choose a role from the candidate pipeline." action={<Link to={ROUTES.COMPANY.JOBS} className="btn-primary">Back to roles</Link>} />;

  const rows = all.filter((item) => !status || item.status === status);
  const eligible = all.filter((item) => ["submitted", "under_review"].includes(item.status) && item.score >= Number(threshold));
  const look = () => {
    const ok = validThreshold(threshold);
    setError(ok ? "" : "Enter a whole-number threshold from 0 to 100.");
    setPreview(ok);
  };
  const apply = () => {
    bulkStage(eligible.map((item) => item.id), "Shortlisted");
    toast({ title: "Shortlist updated", message: `${eligible.length} ${eligible.length === 1 ? "candidate was" : "candidates were"} shortlisted in demo data.` });
    setConfirm(false);
    setPreview(false);
  };

  return (
    <div>
      <PageHeader back={{ to: `/company/jobs/${jobId}/candidates`, label: "Candidates of this role" }} title="CV analysis" context={job.title} />
      <div className="space-y-6">
        <Notice tone="warning">Demo scores are seeded sample data. CV extraction, AI explanations and re-analysis are not simulated.</Notice>
        <Card className="p-5">
          <FormField label="Shortlist threshold" htmlFor="demo-threshold" error={error}>
            <div className="flex gap-2">
              <input id="demo-threshold" type="number" min="0" max="100" value={threshold} onChange={(event) => { setThreshold(event.target.value); setPreview(false); setError(""); }} className="field !w-24" />
              <button type="button" onClick={look} className="btn-secondary">Preview</button>
            </div>
          </FormField>
          {preview && <Notice className="mt-4" action={<button type="button" disabled={!eligible.length} onClick={() => setConfirm(true)} className="btn-dark">Shortlist {eligible.length}</button>}>{eligible.length} of {all.length} candidates would be shortlisted. No changes have been made.</Notice>}
        </Card>
        <Select label="Application stage" value={status} onChange={(value) => { setStatus(value); setPage(1); }} options={[{ value: "", label: "All application stages" }, ...APPLICATION_STATUSES]} className="sm:w-56" />
        <RankingTable rows={rows.slice((page - 1) * 20, page * 20)} onOpen={(row) => setSelected(row.demo)} empty={<EmptyState title="No applications match these filters" />} />
        <Pager page={page} onPage={setPage} hasNext={page * 20 < rows.length} total={`${rows.length} applications`} />
      </div>
      {selected && (
        <Drawer title={selected.name} subtitle="Seeded demo CV match details" onClose={() => setSelected(null)}>
          <div className="space-y-5">
            <p className="text-[40px] font-semibold leading-none tabular-nums text-ink">{selected.cvScore}%</p>
            <SkillChips title="Matched skills" values={selected.matchedSkills} tone="success" />
            <SkillChips title="Skills to review" values={selected.unmatchedSkills} tone="warning" />
            <ParsedEntries title="Education" values={selected.education} render={(item) => list(item.degree, item.institution, item.year)} />
            <ParsedEntries title="Experience" values={selected.work} render={(item) => list(item.role, item.company, item.duration)} />
            <p className="border-t border-[var(--line)] pt-4 text-[13px] text-stone-500">This is sample profile data; no analysis request was sent.</p>
          </div>
        </Drawer>
      )}
      {confirm && <ActionDialog title="Apply demo threshold?" message={`This will move ${eligible.length} sample application${eligible.length === 1 ? "" : "s"} at or above ${threshold}% to Shortlisted.`} confirmLabel={`Shortlist ${eligible.length}`} onConfirm={apply} onClose={() => setConfirm(false)} />}
    </div>
  );
}
