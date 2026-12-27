import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Download, FileSearch, List, LayoutGrid, Loader2 } from "lucide-react";
import { EmptyState, FilterBar, FormField, Notice, PageHeader, PageState, Pager, Segmented, Select, Tabs } from "@/components/app/primitives";
import CompanyBlocked from "@/components/company/CompanyBlocked";
import ApplicantsBoard from "@/components/company/applicants/ApplicantsBoard";
import ApplicantsTable from "@/components/company/applicants/ApplicantsTable";
import StatusDialog from "@/components/applications/StatusDialog";
import { isBlocked } from "@/api/companyApi";
import { applicationsApi } from "@/api/applicationsApi";
import { jobsApi } from "@/api/jobsApi";
import { useDebounced } from "@/hooks/useDebounced";
import { useRemote } from "@/hooks/useRemote";
import { APPLICATION_STATUSES, LIMITS, ORDERINGS, canChangeStatus, statusLabel } from "@/lib/applicationMap";
import { validThreshold } from "@/lib/cvMap";
import { formatDate } from "@/lib/candidateStats";
import { EDUCATION_LEVELS, educationLabel } from "@/lib/jobMap";
import { saveBlob } from "@/lib/download";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";
import { ROUTES } from "@/config/routes";

/** The candidates of one role (/company/jobs/:id/candidates) or of the whole company (/company/candidates). The stage and the view are part of the address: `?stage=shortlisted`, `?view=board`. */
export default function CompanyApplicantsLive() {
  const { id } = useParams();
  return <Applicants key={id || "all"} routeJobId={id || ""} />;
}

function Applicants({ routeJobId }) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canChange = canChangeStatus(user);
  const [jobId, setJobId] = useState(routeJobId);
  const [params, setParams] = useSearchParams();
  const tab = APPLICATION_STATUSES.some((s) => s.value === params.get("stage")) ? params.get("stage") : "";
  const view = params.get("view") === "board" ? "board" : "list";
  const [query, setQuery] = useState("");
  const [education, setEducation] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [minScore, setMinScore] = useState("");
  const [ordering, setOrdering] = useState("-submitted_at");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState([]);
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [version, setVersion] = useState(0);
  const search = useDebounced(query);

  const jobs = useRemote((o) => jobsApi.list({ status: "all", pageSize: 100 }, o), []);
  const counts = useRemote((o) => applicationsApi.counts({ jobId, signal: o.signal }), [jobId, version]);
  const scoreFilter = validThreshold(minScore) ? minScore : "";
  const filters = { jobId, educationLevel: education, submittedAfter: from, submittedBefore: to, search, minCvScore: scoreFilter, ordering };
  const list = useRemote((o) => (view === "list" ? applicationsApi.list({ ...filters, status: tab, page, pageSize: LIMITS.pageSize }, o) : Promise.resolve(null)), [view, JSON.stringify(filters), tab, page, version]);

  if (isBlocked(counts.error) || isBlocked(list.error)) return <CompanyBlocked onRetry={() => setVersion((v) => v + 1)} />;
  if (jobId && (counts.error?.status === 404 || list.error?.status === 404) && page === 1) {
    return <EmptyState title="Role not found" message="This role may have been deleted." action={<Link to={ROUTES.COMPANY.JOBS} className="btn-primary">Back to roles</Link>} />;
  }

  const c = counts.data || {};
  const job = (jobs.data?.results || []).find((j) => j.id === jobId);
  const rows = list.data?.results || [];
  const pages = Math.max(1, Math.ceil((list.data?.count || 0) / LIMITS.pageSize));
  const filtered = Boolean(search || education || from || to || scoreFilter);
  const nothingYet = counts.data && !counts.error && c.total === 0 && !filtered;
  const refresh = () => setVersion((v) => v + 1);
  const setParam = (name, value) => setParams((before) => {
    const next = new URLSearchParams(before);
    if (value) next.set(name, value);
    else next.delete(name);
    return next;
  }, { replace: true });
  const setTab = (stage) => setParam("stage", stage);
  const setView = (next) => setParam("view", next === "board" ? "board" : "");
  const reset = (setter) => (value) => {
    setter(value);
    setPage(1);
    setSelected([]);
  };

  const changeJob = (value) => {
    setJobId(value);
    setPage(1);
    setSelected([]);
    navigate(`${value ? `/company/jobs/${value}/candidates` : ROUTES.COMPANY.CANDIDATES}${view === "board" ? "?view=board" : ""}`, { replace: true });
  };

  const exportJob = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { blob, filename } = await applicationsApi.exportJob(jobId);
      saveBlob(blob, filename || "applications.csv");
      toast({ title: "Candidates exported", message: `Every application of ${job?.title || "this role"} was saved.` });
    } catch (error) {
      toast({ type: "error", title: "Couldn't export", message: error.message });
    } finally {
      setExporting(false);
    }
  };

  // One request per application (the server has no bulk call); each result is reported, the lists are re-read afterwards.
  const moveSelected = async (status, note, options) => {
    setBusy(true);
    let done = 0;
    const failures = [];
    for (const appId of selected) {
      try {
        await applicationsApi.changeStatus(appId, status, note, options);
        done += 1;
      } catch (error) {
        failures.push(error.message);
      }
    }
    setBusy(false);
    setMoving(false);
    setSelected([]);
    refresh();
    if (!failures.length) toast({ title: `${done} moved to ${statusLabel(status)}`, message: options?.notify ? "Each candidate was emailed about the decision." : "Their history was updated." });
    else toast({ type: done ? "warning" : "error", title: done ? `${done} moved, ${failures.length} not` : "Nothing was moved", message: failures[0] });
  };

  const clearFilters = () => {
    setQuery("");
    setEducation("");
    setFrom("");
    setTo("");
    setMinScore("");
    setTab("");
    setPage(1);
    setSelected([]);
  };

  const roleLink = (path) => path.replace(":id", jobId);
  if (nothingYet) {
    return (
      <div>
        <PageHeader context={job?.title} title="Candidates" />
        <EmptyState
          title="No applicants yet"
          message="Share a role's application link and candidates will appear here."
          action={<div className="flex flex-wrap justify-center gap-2"><Link to={ROUTES.COMPANY.JOBS} className="btn-primary">Go to roles</Link>{jobId && <Link to={roleLink(ROUTES.COMPANY.JOB_CV_ANALYSIS)} className="btn-secondary">CV analysis</Link>}</div>}
        />
      </div>
    );
  }

  const stages = [{ value: "", label: "All", count: c.total }, ...APPLICATION_STATUSES.map((s) => ({ value: s.value, label: s.label, count: c[s.value] }))];
  const chips = [
    education && { label: educationLabel(education), onRemove: () => reset(setEducation)("") },
    from && { label: `From ${formatDate(from)}`, onRemove: () => reset(setFrom)("") },
    to && { label: `Until ${formatDate(to)}`, onRemove: () => reset(setTo)("") },
    scoreFilter && { label: `CV match ${scoreFilter}% or more`, onRemove: () => reset(setMinScore)("") },
  ].filter(Boolean);
  const problem = list.status === "error" ? list.error : counts.status === "error" ? counts.error : null;
  const gone = list.error?.status === 404 && page > 1;

  return (
    <div>
      <PageHeader
        context={job?.title}
        title="Candidates"
        subtitle={counts.data ? `${c.total} ${c.total === 1 ? "application" : "applications"}, ${c.submitted} awaiting first review` : "Loading…"}
        actions={jobId && (
          <>
            <Link to={roleLink(ROUTES.COMPANY.JOB_CV_ANALYSIS)} className="btn-secondary"><FileSearch size={16} aria-hidden /> CV analysis</Link>
            <Link to={roleLink(ROUTES.COMPANY.JOB_INTERVIEWS)} className="btn-secondary">Interviews</Link>
            <button type="button" onClick={exportJob} disabled={exporting} className="btn-secondary">
              {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} aria-hidden />} Export CSV
            </button>
          </>
        )}
      />

      {view === "list" && (
        <>
          <div className="hidden sm:block"><Tabs value={tab} onChange={reset(setTab)} options={stages} /></div>
          <Select label="Stage" value={tab} onChange={reset(setTab)} options={stages.map((s) => ({ value: s.value, label: `${s.value ? s.label : "All stages"} (${s.count ?? 0})` }))} className="sm:hidden" />
        </>
      )}
      <div className={`mb-4 ${view === "list" ? "mt-2 sm:mt-4" : ""}`}>
        <FilterBar
          value={query}
          onChange={reset(setQuery)}
          placeholder="Search name, email or reference"
          chips={chips}
          onClear={clearFilters}
          more={(
            <>
              <FormField label="Education" htmlFor="applicants-education">
                <select id="applicants-education" value={education} onChange={(e) => reset(setEducation)(e.target.value)} className="field cursor-pointer">
                  <option value="">Any education</option>
                  {EDUCATION_LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                </select>
              </FormField>
              <FormField label="Applied from" htmlFor="applicants-from"><input id="applicants-from" type="date" value={from} max={to || undefined} onChange={(e) => reset(setFrom)(e.target.value)} className="field" /></FormField>
              <FormField label="Applied to" htmlFor="applicants-to"><input id="applicants-to" type="date" value={to} min={from || undefined} onChange={(e) => reset(setTo)(e.target.value)} className="field" /></FormField>
              <FormField label="Minimum CV match" htmlFor="applicants-score"><input id="applicants-score" type="number" min="0" max="100" step="1" placeholder="0 to 100" value={minScore} onChange={(e) => reset(setMinScore)(e.target.value)} className="field" /></FormField>
            </>
          )}
        >
          <Select label="Role" value={jobId} onChange={changeJob} options={[{ value: "", label: "All roles" }, ...(jobs.data?.results || []).map((j) => ({ value: j.id, label: j.title }))]} className="sm:w-48" />
          {view === "list" && <Select label="Order by" value={ordering} onChange={reset(setOrdering)} options={ORDERINGS} className="sm:w-48" />}
          <Segmented ariaLabel="View" value={view} onChange={setView} className={view === "board" ? "" : "!hidden md:!inline-grid"} options={[{ value: "list", label: "Table", icon: List }, { value: "board", label: "Board", icon: LayoutGrid }]} />
        </FilterBar>
        {from && to && from > to && <p role="alert" className="mt-3 text-[13px] text-amber-800">The start date is after the end date, so nothing can match.</p>}
      </div>

      {canChange && view === "list" && selected.length > 0 && (
        <div className="mb-3 flex min-h-[56px] flex-wrap items-center gap-3 rounded-2xl bg-stone-200/70 px-4 py-2 text-[14px]">
          <p className="font-medium text-ink">{selected.length} selected</p>
          <button type="button" disabled={selected.length > LIMITS.bulk} onClick={() => setMoving(true)} className="btn-dark">Change status…</button>
          {selected.length > LIMITS.bulk && <span className="text-[13px] text-amber-800">Select at most {LIMITS.bulk} at a time.</span>}
          <button type="button" onClick={() => setSelected([])} className="btn-ghost ml-auto hover:!bg-stone-200">Clear</button>
        </div>
      )}

      {problem && (gone
        ? <Notice tone="danger" className="mb-4" title="That page no longer exists." action={<button type="button" onClick={() => setPage(1)} className="btn-secondary">Go to page 1</button>} />
        : <Notice tone="danger" className="mb-4" title={problem.message} onRetry={refresh} />)}

      {view === "board" ? (
        <ApplicantsBoard filters={filters} version={version} />
      ) : list.data ? (
        <div className={`transition-opacity ${list.refreshing ? "opacity-60" : ""}`} aria-busy={list.refreshing}>
          <ApplicantsTable
            rows={rows}
            showRole={!jobId}
            selection={canChange ? {
              selected,
              onToggle: (rowId) => setSelected((s) => (s.includes(rowId) ? s.filter((x) => x !== rowId) : [...s, rowId])),
              onToggleAll: (on) => setSelected(on ? rows.map((a) => a.id) : []),
            } : null}
            empty={<EmptyState title="No candidates match" message="Try a different stage, role or search." action={<button type="button" onClick={clearFilters} className="btn-secondary">Clear filters</button>} />}
          />
        </div>
      ) : list.status !== "error" && <PageState />}

      {view === "list" && <Pager className="mt-4" page={page} onPage={(next) => { setPage(next); setSelected([]); }} pages={pages} hasNext={!!list.data?.hasNext} total={list.data?.count ? `${list.data.count} ${list.data.count === 1 ? "candidate" : "candidates"}` : null} />}

      {moving && <StatusDialog title={`Change status of ${selected.length} ${selected.length === 1 ? "candidate" : "candidates"}`} count={selected.length} busy={busy} onConfirm={moveSelected} onClose={() => setMoving(false)} />}
    </div>
  );
}
