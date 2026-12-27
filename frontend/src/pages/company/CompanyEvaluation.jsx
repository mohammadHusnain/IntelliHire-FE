import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Download, Loader2, RefreshCw } from "lucide-react";
import { EmptyState, FilterBar, FormField, Notice, PageHeader, PageState, Pager, Select } from "@/components/app/primitives";
import Comparison from "@/components/company/evaluation/Comparison";
import EvaluationDrawer from "@/components/company/evaluation/EvaluationDrawer";
import EvaluationTable from "@/components/company/evaluation/EvaluationTable";
import WeightsDialog from "@/components/company/evaluation/WeightsDialog";
import { evaluationApi } from "@/api/evaluationApi";
import { jobsApi } from "@/api/jobsApi";
import { useRemote } from "@/hooks/useRemote";
import { useAuthStore } from "@/store/authStore";
import { APPLICATION_STATUSES, statusLabel } from "@/lib/applicationMap";
import { downloadFile, toCsv } from "@/lib/csv";
import { COMPARE_MAX, PARTIAL_OPTIONS, POLICIES, STAGE_OPTIONS, WEIGHTS, canEditWeights } from "@/lib/evaluationMap";
import { ROUTES } from "@/config/routes";

const EMPTY_ROWS = [];
const NO_FILTERS = { status: "", stage: "", partial: "", minScore: "", maxScore: "" };
const STATUSES = [{ value: "", label: "All statuses" }, ...APPLICATION_STATUSES];
const labelOf = (options, value) => options.find((o) => o.value === value)?.label;

/** The candidates of one role by their total score: what each stage gave, who to compare, and the decision. */
export default function CompanyEvaluation() {
  const user = useAuthStore((state) => state.user);
  const jobsRemote = useRemote((options) => jobsApi.list({ status: "all", pageSize: 100 }, options), []);
  const [jobId, setJobId] = useState("");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [editWeights, setEditWeights] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [comparison, setComparison] = useState(null);
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState("");
  const [opened, setOpened] = useState(null);

  const jobs = jobsRemote.data?.results || EMPTY_ROWS;
  const selectedJobId = jobId || jobs[0]?.id || "";
  const weightsRemote = useRemote((options) => (selectedJobId ? evaluationApi.weights(selectedJobId, options) : Promise.resolve(null)), [selectedJobId]);
  const ranking = useRemote(
    (options) => (selectedJobId ? evaluationApi.ranking(selectedJobId, { ...filters, page, signal: options.signal }) : Promise.resolve({ count: 0, hasNext: false, hasPrevious: false, results: EMPTY_ROWS })),
    [selectedJobId, filters, page, refreshKey],
  );
  const weights = weightsRemote.data;
  const rows = ranking.data?.results || EMPTY_ROWS;
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => !needle || `${row.full_name} ${row.email} ${row.reference}`.toLowerCase().includes(needle));
  }, [rows, query]);
  const chosen = selectedIds.filter((id) => rows.some((row) => row.application_id === id));

  // While a report is being written, ask again every few seconds.
  useEffect(() => {
    if (!rows.some((row) => row.report_status === "generating")) return undefined;
    const timer = setInterval(() => setRefreshKey((value) => value + 1), 4000);
    return () => clearInterval(timer);
  }, [rows]);

  if (!jobsRemote.data) {
    return jobsRemote.status === "error" ? <PageState kind="error" title="Couldn't load your roles" message={jobsRemote.error.message} onRetry={jobsRemote.reload} /> : <PageState title="Loading evaluation roles" />;
  }
  if (!jobs.length) {
    return (
      <div>
        <PageHeader title="Evaluation" />
        <EmptyState title="No roles to evaluate" message="Create a role and receive applications before opening its evaluation workspace." action={<Link to={ROUTES.COMPANY.JOBS} className="btn-primary">Go to roles</Link>} />
      </div>
    );
  }

  const refresh = () => {
    jobsRemote.reload();
    weightsRemote.reload();
    setRefreshKey((value) => value + 1);
  };
  const stopComparing = () => {
    setSelectedIds([]);
    setComparison(null);
  };
  const chooseJob = (id) => {
    setJobId(id);
    setPage(1);
    stopComparing();
  };
  const filter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };
  const toggle = (id) => {
    setSelectedIds((current) => (current.includes(id) ? current.filter((x) => x !== id) : current.length < COMPARE_MAX ? [...current, id] : current));
    setComparison(null);
  };
  const compare = async () => {
    setComparing(true);
    setCompareError("");
    try {
      setComparison(await evaluationApi.compare(selectedJobId, chosen));
    } catch (error) {
      setCompareError(error.message);
    } finally {
      setComparing(false);
    }
  };
  const exportPage = () => {
    const headers = ["Rank", "Reference", "Candidate", "Email", "Status", "CV", "Screening", "Technical", "Composite", "Partial", "Missing stages", "Report", "Decision"];
    const data = shown.map((row) => [row.rank, row.reference, row.full_name, row.email, row.status,
      row.cv_score ?? "", row.screening_score ?? "", row.technical_score ?? "", row.composite_score,
      row.is_partial ? "Yes" : "No", row.missing_stages.join("; "), row.report_status, row.decision || ""]);
    downloadFile(`evaluation-${selectedJobId}-page-${page}.csv`, toCsv(headers, data));
  };

  const count = ranking.data?.count || 0;
  const average = rows.length && Math.round(rows.reduce((sum, row) => sum + Number(row.composite_score), 0) / rows.length);
  const partial = rows.filter((row) => row.is_partial).length;
  const ready = rows.filter((row) => row.report_status === "ready").length;
  const chips = [
    filters.status && { label: statusLabel(filters.status), key: "status" },
    filters.stage && { label: labelOf(STAGE_OPTIONS, filters.stage), key: "stage" },
    filters.partial && { label: labelOf(PARTIAL_OPTIONS, filters.partial), key: "partial" },
    filters.minScore && { label: `At least ${filters.minScore}`, key: "minScore" },
    filters.maxScore && { label: `At most ${filters.maxScore}`, key: "maxScore" },
  ].filter(Boolean).map((chip) => ({ label: chip.label, onRemove: () => filter(chip.key, "") }));
  const clear = () => {
    setFilters(NO_FILTERS);
    setPage(1);
  };
  const score = (key, label) => (
    <FormField label={label} htmlFor={key}>
      <input id={key} type="number" min="0" max="100" value={filters[key]} onChange={(event) => filter(key, event.target.value)} className="field tabular-nums" />
    </FormField>
  );

  return (
    <div>
      <PageHeader
        title="Evaluation"
        subtitle="One total per candidate, from the CV, the screening and the technical interview."
        actions={
          <>
            <button type="button" onClick={refresh} aria-label="Refresh evaluation" title="Refresh" className="btn-icon"><RefreshCw size={16} /></button>
            <button type="button" onClick={exportPage} disabled={!shown.length} className="btn-secondary"><Download size={16} /> Export page</button>
          </>
        }
      />
      <div className="space-y-4">
        <div className="surface flex flex-col gap-4 p-5 md:flex-row md:items-center">
          <Select label="Evaluation role" value={selectedJobId} onChange={chooseJob} options={jobs.map((job) => ({ value: job.id, label: job.title }))} className="w-full md:w-72 md:shrink-0" />
          {weightsRemote.status === "error" && !weights ? <Notice tone="danger" className="flex-1" onRetry={weightsRemote.reload}>{weightsRemote.error.message}</Notice> : (
            <p className="min-w-0 flex-1 text-[14px] leading-6 text-stone-600">
              {weights ? <>{WEIGHTS.map((w, i) => <span key={w.key}>{i > 0 && ", "}{w.label} <span className="font-medium tabular-nums text-ink">{weights[w.key]}%</span></span>)}. {labelOfPolicy(weights.missing_stage_policy)}</> : "Loading how the total is made…"}
            </p>
          )}
          {weights && <button type="button" onClick={() => setEditWeights(true)} className="btn-secondary self-start md:self-auto">Edit weights</button>}
        </div>

        <FilterBar
          value={query}
          onChange={setQuery}
          placeholder="Search this page"
          chips={chips}
          onClear={clear}
          more={
            <>
              <FormField label="Scored stages"><Select label="Filter by scored stage" value={filters.stage} onChange={(value) => filter("stage", value)} options={STAGE_OPTIONS} /></FormField>
              <FormField label="Completeness"><Select label="Filter by partial evaluation" value={filters.partial} onChange={(value) => filter("partial", value)} options={PARTIAL_OPTIONS} /></FormField>
              {score("minScore", "Minimum score")}
              {score("maxScore", "Maximum score")}
            </>
          }
        >
          <Select label="Filter by application status" value={filters.status} onChange={(value) => filter("status", value)} options={STATUSES} className="sm:w-44" />
        </FilterBar>

        {selectedIds.length > 0 && (
          <div className="surface flex flex-wrap items-center gap-2 py-2 pl-5 pr-2">
            <p className="mr-auto text-[14px] text-stone-600"><span className="font-medium tabular-nums text-ink">{chosen.length}</span> of {COMPARE_MAX} selected{chosen.length < 2 && ", choose at least 2"}</p>
            <button type="button" onClick={stopComparing} className="btn-ghost">Clear</button>
            <button type="button" onClick={compare} disabled={chosen.length < 2 || comparing} className="btn-dark">{comparing && <Loader2 size={16} className="animate-spin" />} Compare selected</button>
          </div>
        )}
        {compareError && <Notice tone="danger">{compareError}</Notice>}
        {comparison && <Comparison applications={comparison.applications} onClose={() => setComparison(null)} />}

        {ranking.status === "error" && <Notice tone="danger" onRetry={ranking.reload}>{ranking.error.message}</Notice>}
        {ranking.data ? (
          <>
            {rows.length > 0 && <p className="text-[13px] leading-5 text-stone-500">On this page: average total {average}, {partial} partial, {ready} {ready === 1 ? "report" : "reports"} ready.</p>}
            <EvaluationTable
              rows={shown}
              selected={selectedIds}
              onToggle={toggle}
              onOpen={setOpened}
              empty={<EmptyState title="No ranked candidates" message={query ? "No candidate on this page matches that search." : "Candidates appear when at least one evaluation stage has a score."} />}
            />
            {count > 0 && <Pager page={page} onPage={setPage} hasPrevious={ranking.data.hasPrevious} hasNext={ranking.data.hasNext} total={`${count} ranked ${count === 1 ? "candidate" : "candidates"}`} busy={ranking.status === "loading"} />}
          </>
        ) : ranking.status === "loading" && <PageState title="Loading ranking" />}
      </div>

      {editWeights && weights && (
        <WeightsDialog
          jobId={selectedJobId}
          weights={weights}
          canEdit={canEditWeights(user?.memberRole)}
          onSaved={() => { setEditWeights(false); weightsRemote.reload(); setRefreshKey((value) => value + 1); }}
          onClose={() => setEditWeights(false)}
        />
      )}
      {opened && <EvaluationDrawer key={opened.application_id} row={opened} userRole={user?.memberRole} onClose={() => setOpened(null)} onChanged={() => setRefreshKey((value) => value + 1)} />}
    </div>
  );
}

const labelOfPolicy = (value) => (POLICIES.find((p) => p.value === value) || POLICIES[0]).said;
