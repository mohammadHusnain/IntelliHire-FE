import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Download, FileText } from "lucide-react";
import { ActionMenu, Badge, Card, CardHeader, EmptyState, FactList, PageHeader, PageState, SideLayout } from "@/components/app/primitives";
import CompanyBlocked from "@/components/company/CompanyBlocked";
import AnswerValue from "@/components/applications/AnswerValue";
import StatusDialog from "@/components/applications/StatusDialog";
import ApplicantHistory from "@/components/company/applicants/ApplicantHistory";
import ApplicantNotes from "@/components/company/applicants/ApplicantNotes";
import ApplicantStages from "@/components/company/applicants/ApplicantStages";
import CvAnalysisPanel from "@/components/company/CvAnalysisPanel";
import ScreeningInvitePanel from "@/components/company/ScreeningInvitePanel";
import TechnicalInterviewPanel from "@/components/company/TechnicalInterviewPanel";
import { isBlocked } from "@/api/companyApi";
import { applicationsApi } from "@/api/applicationsApi";
import { cvAnalysisApi } from "@/api/cvAnalysisApi";
import { interviewsApi } from "@/api/interviewsApi";
import { useRemote } from "@/hooks/useRemote";
import { canChangeStatus, cleanFileName, statusLabel, statusTone } from "@/lib/applicationMap";
import { formatDate } from "@/lib/candidateStats";
import { openBlobInTab, saveBlob } from "@/lib/download";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";
import { ROUTES } from "@/config/routes";

/** The usual next step from each status: the page's main button. */
const NEXT = {
  submitted: { to: "under_review", label: "Start review" },
  under_review: { to: "shortlisted", label: "Shortlist" },
  shortlisted: { to: "interview", label: "Move to interview" },
  interview: { to: "selected", label: "Select" },
};

/** One candidate: where they stand, the evidence for a decision (CV, screening, technical, answers), and what the team knows and did. */
export default function CompanyApplicantLive() {
  const { id } = useParams();
  const detail = useRemote((o) => applicationsApi.get(id, o), [id]);

  if (isBlocked(detail.error)) return <CompanyBlocked onRetry={detail.reload} />;
  if (detail.error?.status === 404) {
    return <EmptyState title="Candidate not found" message="This application may not exist, or it belongs to another company." action={<Link to={ROUTES.COMPANY.CANDIDATES} className="btn-primary">Back to candidates</Link>} />;
  }
  if (detail.data) return <Applicant key={detail.data.id} initial={detail.data} />;
  if (detail.status === "error") return <PageState kind="error" title="Couldn't load this candidate" message={detail.error.message} onRetry={detail.reload} />;
  return <PageState title="Loading the candidate" />;
}

function Applicant({ initial }) {
  const user = useAuthStore((s) => s.user);
  const canChange = canChangeStatus(user);
  const [a, setA] = useState(initial);
  // Loaded here, once: the stage bar and the panels below read the same answers.
  const analysis = useRemote((o) => cvAnalysisApi.analysis(a.id, o), [a.id]);
  const sessions = useRemote((o) => interviewsApi.listForApplication(a.id, o), [a.id]);
  const [dialog, setDialog] = useState(null); // null | the status to start with
  const [dialogError, setDialogError] = useState("");
  const [busy, setBusy] = useState(false);
  const [fileBusy, setFileBusy] = useState(false);
  const next = NEXT[a.status];

  const askStatus = (status) => {
    setDialogError("");
    setDialog(status);
  };

  const changeStatus = async (status, text, options) => {
    setBusy(true);
    setDialogError("");
    try {
      setA(await applicationsApi.changeStatus(a.id, status, text, options)); // the server returns the whole application, history included
      setDialog(null);
      toast({ title: `${a.name} is now ${statusLabel(status)}`, message: options?.notify ? "The candidate was emailed about the decision." : "The change is in their history." });
    } catch (error) {
      setDialogError(error.fieldErrors?.status?.[0] || error.fieldErrors?.note?.[0] || error.fieldErrors?.decision?.[0] || error.message);
      if (error.status === 404) setDialog(null);
    } finally {
      setBusy(false);
    }
  };

  const openResume = async () => {
    if (fileBusy) return;
    setFileBusy(true);
    const tab = openBlobInTab(); // opened by the click, so the browser allows it
    try {
      const { blob, filename } = await applicationsApi.downloadResume(a.id);
      const name = cleanFileName(filename || a.resume?.name);
      if (blob.type === "application/pdf" || /\.pdf$/i.test(name)) tab.show(blob, name);
      else {
        tab.fail();
        saveBlob(blob, name);
      }
    } catch (error) {
      tab.fail();
      toast({ type: "error", title: "Couldn't open the CV", message: error.message });
    } finally {
      setFileBusy(false);
    }
  };

  const download = async (fetcher, fallback) => {
    if (fileBusy) return;
    setFileBusy(true);
    try {
      const { blob, filename } = await fetcher();
      saveBlob(blob, cleanFileName(filename || fallback));
    } catch (error) {
      toast({ type: "error", title: "Couldn't download the file", message: error.message });
    } finally {
      setFileBusy(false);
    }
  };
  const downloadResume = () => download(() => applicationsApi.downloadResume(a.id), a.resume.name);

  const more = [
    canChange && next && { label: "Change status", onSelect: () => askStatus("") },
    a.resume && { label: "Open the CV", onSelect: openResume, disabled: fileBusy },
    a.job && { label: "Open the role", to: `/company/jobs/${a.job.id}/preview` },
  ].filter(Boolean);

  return (
    <div>
      <PageHeader
        back={a.job ? { to: `/company/jobs/${a.job.id}/candidates`, label: "Candidates of this role" } : { to: ROUTES.COMPANY.CANDIDATES, label: "All candidates" }}
        title={a.name}
        context={<span className="flex flex-wrap items-center gap-x-3 gap-y-1"><Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>{a.job?.title}</span>}
        subtitle={`Applied ${formatDate(a.submittedAt)}, reference ${a.reference}`}
        actions={
          <>
            {canChange && <button type="button" onClick={() => askStatus(next?.to ?? "")} className="btn-primary">{next?.label ?? "Change status"}</button>}
            {canChange && a.status !== "rejected" && <button type="button" onClick={() => askStatus("rejected")} className="btn-secondary">Reject</button>}
            {more.length > 0 && <ActionMenu label="More actions" items={more} />}
          </>
        }
      />

      <div className="space-y-6">
        <ApplicantStages status={a.status} analysis={analysis} sessions={sessions} />

        <SideLayout
          long
          side={
            <>
              <Card className="p-5">
                <CardHeader title="Contact" />
                <FactList
                  className="mt-4"
                  items={[
                    ["Email", <a href={`mailto:${a.email}`} className="text-brand hover:underline">{a.email}</a>],
                    ["Phone", <a href={`tel:${a.phone.replace(/[^\d+]/g, "")}`} className="text-brand hover:underline">{a.phone}</a>],
                    ["Education", a.educationLabel],
                    ["Institution", a.institution && `${a.institution}${a.graduationYear ? `, graduated ${a.graduationYear}` : ""}`],
                  ]}
                />
                {a.resume && (
                  <div className="mt-5 flex gap-2">
                    <button type="button" onClick={openResume} disabled={fileBusy} className="btn-dark flex-1"><FileText size={16} /> View CV</button>
                    <button type="button" onClick={downloadResume} disabled={fileBusy} aria-label="Download" title="Download the CV" className="btn-icon border border-[var(--line)]"><Download size={16} /></button>
                  </div>
                )}
              </Card>
              <ApplicantNotes applicationId={a.id} notes={a.notes} canAdd={canChange} onAdded={(note) => setA((x) => ({ ...x, notes: [note, ...x.notes] }))} />
              <ApplicantHistory history={a.statusHistory} />
            </>
          }
        >
          <div id="cv" className="scroll-mt-24"><CvAnalysisPanel applicationId={a.id} jobId={a.job?.id} memberRole={user?.memberRole} analysis={analysis} /></div>
          <div id="screening" className="scroll-mt-24"><ScreeningInvitePanel applicationId={a.id} applicationStatus={a.status} memberRole={user?.memberRole} sessions={sessions} /></div>
          <div id="technical" className="scroll-mt-24"><TechnicalInterviewPanel applicationId={a.id} memberRole={user?.memberRole} sessions={sessions} /></div>
          <Card className="p-5 sm:p-6">
            <CardHeader title="Application answers" />
            {a.answers.length === 0 ? <p className="mt-2 text-[14px] text-stone-600">This role has no extra questions.</p> : (
              <ul className="mt-2 divide-y divide-[var(--line)]">
                {a.answers.map((x) => (
                  <li key={x.key} className="py-4 last:pb-0">
                    <p className="text-[13px] leading-5 text-stone-500">{x.label}</p>
                    <div className="mt-1 text-[14px] leading-6 text-ink"><AnswerValue answer={x} busy={fileBusy} onDownload={(key) => download(() => applicationsApi.downloadFile(a.id, key), x.value?.name)} /></div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </SideLayout>
      </div>

      {dialog !== null && <StatusDialog title={`Change status of ${a.name}`} current={a.status} initial={dialog} busy={busy} error={dialogError} onConfirm={changeStatus} onClose={() => !busy && setDialog(null)} />}
    </div>
  );
}
