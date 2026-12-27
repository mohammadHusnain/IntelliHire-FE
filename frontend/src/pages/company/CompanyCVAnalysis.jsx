import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { RefreshCw, SlidersHorizontal } from "lucide-react";
import { Card, EmptyState, Notice, PageHeader, PageState, Pager, ProgressBar, Select } from "@/components/app/primitives";
import CompanyBlocked from "@/components/company/CompanyBlocked";
import AnalysisDrawer from "@/components/company/screening/AnalysisDrawer";
import CvAnalysisDemo from "@/components/company/screening/CvAnalysisDemo";
import RankingTable from "@/components/company/screening/RankingTable";
import RunDialog from "@/components/company/screening/RunDialog";
import ScreeningSettings from "@/components/company/screening/ScreeningSettings";
import ThresholdCard from "@/components/company/screening/ThresholdCard";
import { cvAnalysisApi } from "@/api/cvAnalysisApi";
import { isBlocked } from "@/api/companyApi";
import { jobsApi } from "@/api/jobsApi";
import { useRemote } from "@/hooks/useRemote";
import { APPLICATION_STATUSES } from "@/lib/applicationMap";
import { ANALYSIS_STATES, canManageScreening, canRunScreening } from "@/lib/cvMap";
import { USE_MOCK_API } from "@/config/env";
import { ROUTES } from "@/config/routes";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";

const STAGES = [{ value: "", label: "All application stages" }, ...APPLICATION_STATUSES];
/** How often the progress endpoint is asked again while a run is working. */
const POLL_MS = 4000;
const NO_FILTERS = { status: "", analysisStatus: "", minScore: "" };
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export default function CompanyCVAnalysis() {
  const { id: jobId } = useParams();
  return USE_MOCK_API ? <CvAnalysisDemo key={jobId} jobId={jobId} /> : <Workspace key={jobId} jobId={jobId} />;
}

/** The CVs of one role, ranked against it: how far the reading is, from which score someone is shortlisted, and the evidence per person. */
function Workspace({ jobId }) {
  const user = useAuthStore((state) => state.user);
  const job = useRemote((options) => jobsApi.get(jobId, options), [jobId]);
  const configRemote = useRemote((options) => cvAnalysisApi.config(jobId, options), [jobId]);
  const progress = useRemote((options) => cvAnalysisApi.progress(jobId, options), [jobId]);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const ranking = useRemote(
    (options) => cvAnalysisApi.ranking(jobId, { ...filters, page, pageSize: 20, ...options }),
    [jobId, filters, page, refreshKey],
  );
  const [selected, setSelected] = useState(null);
  const [settings, setSettings] = useState(false);
  const [configSaved, setConfigSaved] = useState(null);
  const [askRun, setAskRun] = useState(""); // "" or the mode the dialog starts with
  const [runBusy, setRunBusy] = useState(false);
  const [runError, setRunError] = useState("");
  const [retrying, setRetrying] = useState("");

  const manager = canManageScreening(user);
  const runner = canRunScreening(user);
  const config = configSaved || configRemote.data;
  const p = progress.data;
  const working = Boolean(p?.in_progress);

  const refreshAll = () => {
    job.reload();
    configRemote.reload();
    progress.reload();
    setRefreshKey((value) => value + 1);
  };

  // While the server says a run is working, ask it again every few seconds. When it stops,
  // re-read the ranking once, because the scores have just changed.
  const wasWorking = useRef(false);
  useEffect(() => {
    if (wasWorking.current && !working) setRefreshKey((value) => value + 1);
    wasWorking.current = working;
    if (!working) return undefined;
    const timer = setInterval(() => progress.reload(), POLL_MS);
    return () => clearInterval(timer);
    // `progress.reload` is stable enough for this: it only bumps an internal counter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [working]);

  if ([job, configRemote, progress, ranking].some((remote) => isBlocked(remote.error))) return <CompanyBlocked onRetry={refreshAll} />;
  if (job.error?.status === 404) {
    return <EmptyState title="Role not found" message="This role may have been removed or may belong to another company." action={<Link to={ROUTES.COMPANY.JOBS} className="btn-primary">Back to roles</Link>} />;
  }
  if (!job.data) {
    return job.status === "error" ? <PageState kind="error" title="Couldn't load this role" message={job.error.message} onRetry={job.reload} /> : <PageState title="Loading the CV analysis workspace" />;
  }

  const filter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };
  const filtered = Object.values(filters).some(Boolean);
  const clear = () => {
    setFilters(NO_FILTERS);
    setPage(1);
  };

  const startRun = async (mode) => {
    setRunBusy(true);
    setRunError("");
    try {
      const { queued } = await cvAnalysisApi.run(jobId, mode);
      progress.reload();
      setRefreshKey((value) => value + 1);
      toast({
        title: queued ? `${count(queued, "CV", "CVs")} ${mode === "rescore" ? "re-scored" : "queued"}` : "Nothing to do",
        message: queued ? "Progress updates as the work finishes." : "Every CV of this role is already up to date.",
      });
    } catch (error) {
      setRunError(error.message);
    } finally {
      setAskRun("");
      setRunBusy(false);
    }
  };

  /** One CV again (guide §6.3, "show Retry to HR"). */
  const retryOne = async (applicationId) => {
    setRetrying(applicationId);
    setRunError("");
    try {
      await cvAnalysisApi.rerun(applicationId);
      toast({ title: "Analysis queued", message: "This CV will be read again in the background." });
      progress.reload();
      setRefreshKey((value) => value + 1);
    } catch (error) {
      setRunError(error.message);
    } finally {
      setRetrying("");
    }
  };

  const stale = p?.stale_scores ?? 0;
  const waiting = p ? p.queued + p.processing : 0;
  const rest = p && [
    waiting > 0 && `${waiting} in the queue`,
    p.failed > 0 && `${p.failed} failed`,
    p.manual_review > 0 && `${p.manual_review} to review by hand`,
    p.not_analysed > 0 && `${count(p.not_analysed, "CV has", "CVs have")} never been analysed`,
    p.paused > 0 && `${count(p.paused, "queued CV waits", "queued CVs wait")} for the company or the daily limit`,
  ].filter(Boolean).join(", ");

  return (
    <div>
      <PageHeader
        back={{ to: `/company/jobs/${jobId}/candidates`, label: "Candidates of this role" }}
        title="CV analysis"
        context={job.data.title}
        actions={
          <>
            <button type="button" onClick={refreshAll} className="btn-icon" aria-label="Refresh CV analysis" title="Refresh"><RefreshCw size={16} /></button>
            <button type="button" onClick={() => setSettings(true)} className="btn-secondary"><SlidersHorizontal size={16} aria-hidden /> Scoring settings</button>
            {runner && <button type="button" onClick={() => setAskRun("missing")} disabled={runBusy || working} className="btn-primary">{working ? "Running…" : "Run screening"}</button>}
          </>
        }
      />

      <div className="space-y-6">
        {runError && <Notice tone="danger">{runError}</Notice>}
        {config?.warnings?.map((warning) => <Notice key={warning} tone="warning">{warning}</Notice>)}
        {stale > 0 && (
          <section aria-label="Scores are out of date">
            <Notice tone="warning" title="Scores are out of date" action={runner && <button type="button" onClick={() => setAskRun("rescore")} disabled={runBusy || working} className="btn-secondary">Re-score</button>}>
              {count(stale, "score was", "scores were")} computed before this role&apos;s requirements or weights last changed. Nothing is re-scored until you ask for it.
            </Notice>
          </section>
        )}

        <Card className="p-5" aria-label="Screening progress">
          {progress.status === "error" ? <Notice tone="danger" onRetry={progress.reload}>{progress.error.message}</Notice> : !p ? <p className="text-[14px] text-stone-500">Loading the progress…</p> : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[14px] leading-5">
                <p className="font-medium text-ink">{p.completed} of {count(p.total_applications, "CV", "CVs")} analysed</p>
                <p className="text-[13px] text-stone-500"><span className="font-medium tabular-nums text-ink">{p.percent_done}%</span> of the CVs that were started</p>
              </div>
              <ProgressBar value={p.percent_done} className="mt-3" />
              {working && <p role="status" className="mt-3 text-[13px] leading-5 text-stone-600">A run is working on this role. This line updates by itself.</p>}
              {rest && <p className="mt-3 text-[13px] leading-5 text-stone-500">{rest}.</p>}
            </>
          )}
        </Card>

        <ThresholdCard
          jobId={jobId}
          config={config}
          manager={manager}
          onSaved={(updated) => { setConfigSaved(updated); configRemote.reload(); }}
          onApplied={() => { setConfigSaved(null); refreshAll(); }}
        />

        <section aria-label="Ranked applications" className="space-y-4">
          <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
            <Select label="Application stage" value={filters.status} onChange={(value) => filter("status", value)} options={STAGES} className="sm:w-56" />
            <Select label="Analysis state" value={filters.analysisStatus} onChange={(value) => filter("analysisStatus", value)} options={ANALYSIS_STATES} className="sm:w-48" />
            <label className="flex items-center gap-2 text-[14px] text-stone-600">
              Minimum score <input type="number" min="0" max="100" value={filters.minScore} onChange={(event) => filter("minScore", event.target.value)} className="field !w-20 tabular-nums" />
            </label>
            {filtered && <button type="button" onClick={clear} className="btn-ghost justify-self-start">Clear filters</button>}
          </div>
          {ranking.status === "error" && <Notice tone="danger" onRetry={ranking.reload}>{ranking.error.message}</Notice>}
          {ranking.data ? (
            <>
              <RankingTable
                rows={ranking.data.results}
                onOpen={setSelected}
                onRetry={runner ? retryOne : null}
                retrying={retrying}
                empty={filtered ? <EmptyState title="No applications match these filters" action={<button type="button" onClick={clear} className="btn-secondary">Clear filters</button>} /> : <EmptyState title="No applications yet" message="The CVs of this role are ranked here once people apply." />}
              />
              {ranking.data.count > 0 && <Pager page={page} onPage={setPage} hasNext={!!ranking.data.hasNext} total={count(ranking.data.count, "application", "applications")} busy={ranking.status === "loading"} />}
            </>
          ) : ranking.status === "loading" && <PageState title="Loading ranked applicants" />}
        </section>
      </div>

      {selected && <AnalysisDrawer row={selected} onClose={() => setSelected(null)} onRetry={runner ? () => retryOne(selected.id) : null} retrying={retrying === selected.id} />}
      {settings && (
        <ScreeningSettings
          jobId={jobId}
          config={config}
          manager={manager}
          loadError={configRemote.error}
          onReload={configRemote.reload}
          onSaved={(updated) => { setConfigSaved(updated); configRemote.reload(); progress.reload(); }}
          onClose={() => setSettings(false)}
        />
      )}
      {askRun && <RunDialog initial={askRun} busy={runBusy} onRun={startRun} onClose={() => !runBusy && setAskRun("")} />}
    </div>
  );
}
