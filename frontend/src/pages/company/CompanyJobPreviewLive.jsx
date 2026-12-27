import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Check, Copy, Loader2, XCircle } from "lucide-react";
import { ActionMenu, Badge, Card, EmptyState, Notice, PageState } from "@/components/app/primitives";
import CompanyBlocked from "@/components/company/CompanyBlocked";
import ApplicationFormFields from "@/components/jobs/ApplicationFormFields";
import JobSummary from "@/components/jobs/JobSummary";
import ReopenDialog from "@/components/jobs/ReopenDialog";
import { isBlocked } from "@/api/companyApi";
import { jobsApi } from "@/api/jobsApi";
import { useJobActions } from "@/hooks/useJobActions";
import { useRemote } from "@/hooks/useRemote";
import { JOB_STATUS, canEditJobs, canManageJobs, formatDeadline } from "@/lib/jobMap";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";
import { ROUTES } from "@/config/routes";

/** "How candidates see it": the real application form of a role, exactly as the public page builds it. */
export default function CompanyJobPreviewLive() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canEdit = canEditJobs(user);
  const canManage = canManageJobs(user);
  const [copied, setCopied] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [reopenError, setReopenError] = useState("");

  const job = useRemote((o) => jobsApi.get(id, o), [id]);
  const schema = useRemote((o) => jobsApi.formPreview(id, o), [id]);
  const refresh = () => {
    job.reload();
    schema.reload();
  };
  const actions = useJobActions({ onChanged: refresh });

  if (isBlocked(job.error) || isBlocked(schema.error)) return <CompanyBlocked onRetry={refresh} />;
  if (job.error?.status === 404 || schema.error?.status === 404) {
    return <EmptyState title="Role not found" message="This role may have been deleted." action={<Link to={ROUTES.COMPANY.JOBS} className="btn-secondary">Back to roles</Link>} />;
  }
  if (!job.data || !schema.data) {
    const error = (!job.data && job.error) || (!schema.data && schema.error);
    return <PageState kind={error ? "error" : "loading"} message={error?.message} onRetry={refresh} />;
  }

  const j = job.data;
  const s = schema.data;
  const status = JOB_STATUS[j.status] || { label: j.status, tone: "neutral" };
  const working = actions.busy.has(j.id);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(j.shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      toast({ title: "Link copied", message: "Paste it anywhere candidates will see it." });
    } catch {
      toast({ type: "error", title: "Could not copy", message: "Select the link and copy it manually." });
    }
  };

  const publish = async () => {
    const result = await actions.publish(j);
    if (result && actions.isError(result) && result.error.status === 400) navigate(`/company/jobs/${j.id}/edit`);
  };

  const reopen = async (deadline) => {
    setReopenError("");
    const result = await actions.reopen(j, deadline);
    if (result && actions.isError(result)) setReopenError(result.error.fieldErrors?.deadline?.[0] || result.error.message);
    else if (result) setReopening(false);
  };

  return (
    <div>
      <Card className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 text-[14px] text-stone-600 sm:px-5">
        <div className="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-x-4 gap-y-1">
          <Badge tone={status.tone}>{status.label}</Badge>
          <Link to={`/company/jobs/${j.id}/candidates`} className="quiet-link tabular-nums">{j.applicationsCount} {j.applicationsCount === 1 ? "application" : "applications"}</Link>
          {j.expired && <span className="text-amber-800">Deadline passed</span>}
          {j.deadline && <span className="tabular-nums">{j.status === "open" && !j.expired && `${j.daysLeft} ${j.daysLeft === 1 ? "day" : "days"} left, `}{formatDeadline(j.deadline)}</span>}
          {j.status === "closed" && <span>{j.closeReason === "deadline" ? "Closed: the deadline passed" : "Closed by your team"}</span>}
          {j.status === "draft" && <span>Publish the role to get its application link.</span>}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {j.status === "open" && j.shareUrl && (
            <>
              <input readOnly aria-label="Application link" value={j.shareUrl} onFocus={(e) => e.target.select()} className="field min-w-0 basis-full sm:w-56 sm:basis-auto" />
              <button type="button" onClick={copy} className="btn-primary flex-1 sm:flex-none">{copied ? <Check size={16} /> : <Copy size={16} />} Copy link</button>
            </>
          )}
          {canEdit && j.status === "draft" && <button type="button" disabled={working} onClick={publish} className="btn-primary flex-1 sm:flex-none">{working && <Loader2 size={16} className="animate-spin" />} Publish</button>}
          {canManage && j.status === "closed" && <button type="button" disabled={working} onClick={() => { setReopenError(""); setReopening(true); }} className="btn-primary flex-1 sm:flex-none">Reopen</button>}
          {canEdit && j.status !== "closed" && <Link to={`/company/jobs/${j.id}/edit`} className="btn-secondary flex-1 sm:flex-none">Edit</Link>}
          {canEdit && j.status === "open" && <ActionMenu label="More for this role" items={[{ label: "Close role", icon: XCircle, disabled: working, onSelect: () => actions.close(j) }]} />}
        </div>
      </Card>

      <p className="mt-6 text-center text-[13px] text-stone-500">This is the page your application link opens.</p>
      <Card className="mx-auto mt-3 max-w-[820px] p-5 sm:p-10">
        <JobSummary job={s.job} />
        <div className="mt-10 border-t border-[var(--line)] pt-8">
          <h2 className="text-[20px] font-semibold leading-7 text-ink">The application form</h2>
          <p className="mt-1 text-[14px] text-stone-500">Exactly what candidates fill in. Fields marked * are required.</p>
          {!s.accepting && <Notice tone="warning" className="mt-4">{s.message || "This role is not accepting applications."}</Notice>}
          <div className="mt-6"><ApplicationFormFields fields={s.fields} readOnly idPrefix="preview" /></div>
        </div>
      </Card>

      {reopening && <ReopenDialog title={j.title} busy={working} error={reopenError} onConfirm={reopen} onClose={() => setReopening(false)} />}
    </div>
  );
}
