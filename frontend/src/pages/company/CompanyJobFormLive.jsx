import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { EmptyState, Notice, PageHeader, PageState } from "@/components/app/primitives";
import CompanyBlocked from "@/components/company/CompanyBlocked";
import ApplicationFormBuilder from "@/components/jobs/ApplicationFormBuilder";
import HiringModeCard from "@/components/company/HiringModeCard";
import RoleFields from "@/components/company/roles/RoleFields";
import RoleSections from "@/components/company/roles/RoleSections";
import ReopenDialog from "@/components/jobs/ReopenDialog";
import { isBlocked } from "@/api/companyApi";
import { cvAnalysisApi } from "@/api/cvAnalysisApi";
import { jobFieldsApi } from "@/api/jobFieldsApi";
import { jobsApi } from "@/api/jobsApi";
import { useJobActions } from "@/hooks/useJobActions";
import { useRemote } from "@/hooks/useRemote";
import { skillsForRole } from "@/lib/interview/questionBank";
import {
  blankJobForm,
  canEditJobs,
  canManageJobs,
  changedJobFields,
  draftProblems,
  fieldBody,
  formFromField,
  formFromJob,
  jobBody,
  mapJobErrors,
  publishProblems,
} from "@/lib/jobMap";
import { validThreshold } from "@/lib/cvMap";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";
import { ROUTES } from "@/config/routes";

const DEFAULT_HIRING = { mode: "manual", threshold: "70" };
const ERROR_KEYS = ["title", "department", "description", "responsibilities", "employmentType", "workMode", "location", "requiredSkills", "softSkills", "minExperienceYears", "educationLevel", "salaryMin", "salaryMax", "salaryCurrency", "openings", "deadline"];

/** New role and edit role, against the real backend. Draft and publish are separate actions. */
export default function CompanyJobFormLive() {
  const { id } = useParams();
  const user = useAuthStore((s) => s.user);
  const departments = useRemote((o) => jobsApi.departments(o), []);
  const loaded = useRemote((o) => (id ? jobsApi.get(id, o) : Promise.resolve(null)), [id]);
  const screening = useRemote((o) => (id ? cvAnalysisApi.config(id, o) : Promise.resolve(null)), [id]);

  if (!canEditJobs(user)) {
    return <PageState kind="denied" title="You can't edit roles" message="Only company admins, HR managers and recruiters can create or change roles." action={<Link to={ROUTES.COMPANY.JOBS} className="btn-secondary">Back to roles</Link>} />;
  }
  if (isBlocked(loaded.error)) return <CompanyBlocked onRetry={loaded.reload} />;
  if (id && loaded.error?.status === 404) {
    return <EmptyState title="Role not found" message="This role may have been deleted." action={<Link to={ROUTES.COMPANY.JOBS} className="btn-secondary">Back to roles</Link>} />;
  }
  if (id && !loaded.data) return <PageState kind={loaded.status === "error" ? "error" : "loading"} message={loaded.error?.message} onRetry={loaded.reload} />;

  // Keyed by the job id and its server version, so a new load starts from what the server has.
  return (
    <JobForm
      key={loaded.data ? `${loaded.data.id}:${loaded.data.updatedAt}` : "new"} job={loaded.data} departments={departments.data || []}
      reload={loaded.reload} screening={screening.data} screeningLoading={Boolean(id) && !screening.data && !screening.error} onScreeningSaved={screening.reload}
    />
  );
}

function JobForm({ job, departments, reload, screening, screeningLoading, onScreeningSaved }) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canManage = canManageJobs(user);
  const base = useMemo(() => (job ? formFromJob(job) : blankJobForm()), [job]);
  const [form, setForm] = useState(base);
  const [errors, setErrors] = useState({});
  const [customProblems, setCustomProblems] = useState([]);
  const [saving, setSaving] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [reopenError, setReopenError] = useState("");
  const formRef = useRef(null);
  const actions = useJobActions({ onChanged: () => reload() });
  // Questions written before the role exists; added to the server right after it is created.
  const [pendingFields, setPendingFields] = useState([]);
  // The hiring mode and threshold (Module 6 screening settings), saved with the role by admins and HR managers.
  const hiringBase = useMemo(() => (screening ? { mode: screening.mode || "manual", threshold: String(screening.shortlist_threshold ?? 70) } : DEFAULT_HIRING), [screening]);
  const [hiringDraft, setHiringDraft] = useState(null);
  const hiring = hiringDraft ?? hiringBase;
  const hiringChanged = hiring.mode !== hiringBase.mode || Number(hiring.threshold) !== Number(hiringBase.threshold);
  const [hiringError, setHiringError] = useState("");

  const status = job?.status || "draft";
  const isOpen = status === "open";
  const closed = status === "closed";
  const expired = Boolean(job?.expired);
  const readOnly = closed || expired;
  const dirty = JSON.stringify(form) !== JSON.stringify(base) || (canManage && hiringChanged) || pendingFields.length > 0;

  useEffect(() => {
    if (!dirty) return;
    const guard = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => (e[key] ? { ...e, [key]: "" } : e));
  };

  const suggestions = useMemo(() => (form.title ? skillsForRole(form.title) || [] : []), [form.title]);
  const focusFirst = () => requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());

  const showServerErrors = (error) => {
    const mapped = mapJobErrors(error.fieldErrors);
    const known = Object.fromEntries(Object.entries(mapped).filter(([k]) => ERROR_KEYS.includes(k)));
    setCustomProblems(mapped.customFieldsAll || []);
    if (Object.keys(known).length || mapped.customFieldsAll) {
      setErrors(known);
      focusFirst();
      toast({ type: "error", title: "Check the highlighted fields", message: "The server found problems with this role." });
    } else {
      toast({ type: error.status === 409 ? "warning" : "error", title: error.status === 409 ? "Can't change that" : "Not saved", message: error.message });
    }
    if (error.status === 409) reload();
  };

  /** The hiring mode and threshold, when an admin or HR manager changed them. */
  const saveHiring = async (jobId) => {
    if (!canManage || !hiringChanged) return;
    await cvAnalysisApi.updateConfig(jobId, { mode: hiring.mode, shortlist_threshold: Number(hiring.threshold) });
    setHiringDraft(null);
    onScreeningSaved?.();
  };

  /** What only an existing role can take: the questions written before it was saved, then the hiring mode. */
  const finishNew = async (created) => {
    try {
      for (const field of pendingFields) await jobFieldsApi.add(created.id, fieldBody(formFromField(field)));
      await saveHiring(created.id);
      return true;
    } catch (error) {
      toast({ type: "warning", title: "Role saved as a draft", message: `Some settings were not saved: ${error.message} Check them and save again.` });
      return false;
    }
  };

  /** Saves what changed (a new role is created). Returns the saved job, or null. */
  const save = async ({ publish = false } = {}) => {
    const local = publish ? publishProblems(form) : draftProblems(form);
    const badThreshold = canManage && !validThreshold(hiring.threshold);
    setHiringError(badThreshold ? "Enter a whole number from 0 to 100." : "");
    setErrors(local);
    setCustomProblems([]);
    if (Object.keys(local).length || badThreshold) {
      toast({ type: "error", title: "Check the highlighted fields", message: publish ? "A published role needs every highlighted item." : "Fix the highlighted fields to save." });
      focusFirst();
      return null;
    }
    if (saving) return null;
    setSaving(true);
    try {
      if (!job) return await jobsApi.create(jobBody(form), { publish });
      const changes = changedJobFields(form, base);
      const saved = Object.keys(changes).length ? await jobsApi.update(job.id, changes) : job;
      await saveHiring(job.id);
      return saved;
    } catch (error) {
      showServerErrors(error);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const saveDraft = async () => {
    const saved = await save();
    if (!saved) return;
    if (!job) await finishNew(saved);
    toast({ title: job ? "Draft saved" : "Draft created", message: job ? `${saved.title} is saved.` : "Now add your own application questions, then publish." });
    if (!job) navigate(`/company/jobs/${saved.id}/edit`, { replace: true });
    else reload();
  };

  const saveOpen = async () => {
    const saved = await save();
    if (!saved) return;
    toast({ title: "Changes saved", message: `${saved.title} is updated.` });
    reload();
  };

  const publish = async () => {
    if (!job && (pendingFields.length || hiringChanged)) {
      // The role is created as a draft first, so its questions and hiring mode are in place before anyone can apply.
      if (Object.keys(publishProblems(form)).length) return save({ publish: true });
      const created = await save();
      if (!created) return;
      const finished = await finishNew(created);
      const result = finished ? await actions.publish(created, { quiet: true }) : null;
      if (result && !actions.isError(result)) {
        toast({ title: "Role published", message: `${created.title} is now collecting applications.` });
        navigate(`/company/jobs/${created.id}/preview`);
      } else {
        if (result) toast({ type: "error", title: "Saved as a draft, not published", message: result.error.message });
        navigate(`/company/jobs/${created.id}/edit`, { replace: true });
      }
      return;
    }
    if (!job) {
      const created = await save({ publish: true });
      if (created) {
        toast({ title: "Role published", message: `${created.title} is now collecting applications.` });
        navigate(`/company/jobs/${created.id}/preview`);
      }
      return;
    }
    const saved = await save({ publish: true });
    if (!saved) return;
    const result = await actions.publish(saved, { quiet: true });
    if (result && !actions.isError(result)) navigate(`/company/jobs/${job.id}/preview`);
    else if (result && actions.isError(result)) showServerErrors(result.error);
  };

  const reopen = async (deadline) => {
    setReopenError("");
    const result = await actions.reopen(job, deadline);
    if (result && actions.isError(result)) setReopenError(result.error.fieldErrors?.deadline?.[0] || result.error.message);
    else if (result) setReopening(false);
  };

  const working = saving || (job && actions.busy.has(job.id));

  const missing = !readOnly && !isOpen ? publishProblems(form) : {};
  const state = dirty ? "Changes not saved" : !job ? "New role" : isOpen ? "Published, no changes" : "Draft, saved";

  return (
    <div className="-mb-16">
      <PageHeader context={job?.title} title={job ? "Edit role" : "New role"} />

      {closed && (
        <Notice className="mb-6" action={canManage && <button type="button" onClick={() => { setReopenError(""); setReopening(true); }} className="btn-secondary">Reopen with a new deadline</button>}>
          This role is closed ({job.closeReason === "deadline" ? "the deadline passed" : "closed by your team"}), so it is read-only.
        </Notice>
      )}
      {expired && (
        <Notice tone="warning" className="mb-6" action={<button type="button" disabled={working} onClick={() => actions.close(job)} className="btn-secondary">Close the role</button>}>
          The deadline passed, so this role can&apos;t be edited and no longer takes applications. Close it, then reopen it with a new deadline.
        </Notice>
      )}

      <div className="person-layout">
        <RoleSections missing={missing} className="wide-only" />
        <div className="min-w-0 max-w-[840px] space-y-6">
          <form ref={formRef} noValidate onSubmit={(e) => e.preventDefault()} className="space-y-6">
            {/* On an open role the server allows only some fields to change (everything else answers 409 field_locked). */}
            <RoleFields
              form={form} set={set} errors={errors} readOnly={readOnly} locked={isOpen} departments={departments} suggestions={suggestions}
              daysLeft={isOpen && !expired ? job.daysLeft : null}
            />
            <HiringModeCard
              mode={hiring.mode} threshold={hiring.threshold} thresholdError={hiringError}
              disabled={!canManage || readOnly || screeningLoading}
              onMode={(mode) => setHiringDraft({ ...hiring, mode })}
              onThreshold={(threshold) => { setHiringError(""); setHiringDraft({ ...hiring, threshold }); }}
              readOnlyNote={canManage ? "" : "Only company admins and HR managers can change the hiring mode."}
            />
            {customProblems.length > 0 && (
              <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] leading-6 text-red-800">
                <p className="font-medium">Fix these application questions first:</p>
                <ul className="list-disc pl-5">{customProblems.map((p) => <li key={p}>{p}</li>)}</ul>
              </div>
            )}
          </form>
          {job
            ? <ApplicationFormBuilder key={job.id} job={job} canEdit onChanged={() => {}} />
            : <ApplicationFormBuilder key="new" job={null} canEdit onChanged={setPendingFields} />}
        </div>
      </div>

      {/* The buttons sit on the left: notifications appear bottom right and must never cover them. */}
      {readOnly ? <div className="h-16" /> : (
        <div className="save-bar">
          {isOpen ? (
            <button type="button" disabled={working || !dirty} onClick={saveOpen} className="btn-primary">{saving && <Loader2 size={16} className="animate-spin" />} Save changes</button>
          ) : (
            <>
              <button type="button" disabled={working} onClick={publish} className="btn-primary">{working && <Loader2 size={16} className="animate-spin" />} Publish role</button>
              <button type="button" disabled={working} onClick={saveDraft} className="btn-secondary">{saving && <Loader2 size={16} className="animate-spin" />} Save as draft</button>
            </>
          )}
          {job && <Link to={`/company/jobs/${job.id}/preview`} className="btn-secondary">Preview</Link>}
          <p role="status" className={`save-state ${dirty ? "text-ink" : "text-stone-500"}`}>{state}</p>
        </div>
      )}

      {reopening && <ReopenDialog title={job.title} busy={actions.busy.has(job.id)} error={reopenError} onConfirm={reopen} onClose={() => setReopening(false)} />}
    </div>
  );
}
