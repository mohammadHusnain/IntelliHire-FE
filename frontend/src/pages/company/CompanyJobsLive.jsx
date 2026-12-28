import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { ActionDialog, EmptyState, FilterBar, Notice, PageHeader, PageState, Pager, RowList, Select, Tabs } from "@/components/app/primitives";
import CompanyBlocked from "@/components/company/CompanyBlocked";
import RoleRow from "@/components/company/roles/RoleRow";
import ReopenDialog from "@/components/jobs/ReopenDialog";
import { isBlocked } from "@/api/companyApi";
import { jobsApi } from "@/api/jobsApi";
import { useDebounced } from "@/hooks/useDebounced";
import { useJobActions } from "@/hooks/useJobActions";
import { useRemote } from "@/hooks/useRemote";
import { EMPLOYMENT_TYPES, canEditJobs, canManageJobs, employmentLabel } from "@/lib/jobMap";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";
import { ROUTES } from "@/config/routes";

const PAGE_SIZE = 20;
const TABS = [
  { value: "open", label: "Open" },
  { value: "draft", label: "Drafts" },
  { value: "closed", label: "Closed" },
  { value: "all", label: "All" },
];
const ORDERINGS = [
  { value: "-created_at", label: "Newest first" },
  { value: "deadline", label: "Deadline: soonest" },
  { value: "-applications_count", label: "Most applications" },
];
/** The company's roles. Tabs, search, filters, order and pages are all done by the server. `?tab=draft` opens on that tab. */
export default function CompanyJobsLive() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canEdit = canEditJobs(user);
  const canManage = canManageJobs(user);
  const [params] = useSearchParams();
  const [tab, setTab] = useState(() => (TABS.some((t) => t.value === params.get("tab")) ? params.get("tab") : "open"));
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [type, setType] = useState("");
  const [ordering, setOrdering] = useState("-created_at");
  const [page, setPage] = useState(1);
  const [confirm, setConfirm] = useState(null);
  const [reopening, setReopening] = useState(null);
  const [reopenError, setReopenError] = useState("");
  const search = useDebounced(query);

  const counts = useRemote((o) => jobsApi.counts(o), []);
  const departments = useRemote((o) => jobsApi.departments(o), []);
  const list = useRemote((o) => jobsApi.list({ status: tab, department, employmentType: type, search, ordering, page, pageSize: PAGE_SIZE }, o), [tab, department, type, search, ordering, page]);
  const refresh = () => {
    counts.reload();
    departments.reload();
    list.reload();
  };
  const actions = useJobActions({ onChanged: refresh });

  if (isBlocked(list.error) || isBlocked(counts.error)) return <CompanyBlocked onRetry={refresh} />;

  const c = counts.data || { open: 0, draft: 0, closed: 0, all: 0 };
  const rows = list.data?.results || [];
  const pages = Math.max(1, Math.ceil((list.data?.count || 0) / PAGE_SIZE));
  const loadingFirst = list.status === "loading" && !list.data;
  const filtered = Boolean(search || department || type);
  const reset = (setter) => (value) => {
    setter(value);
    setPage(1);
  };

  const clearFilters = () => {
    setQuery("");
    setDepartment("");
    setType("");
    setPage(1);
  };

  const copyLink = async (job) => {
    try {
      await navigator.clipboard.writeText(job.shareUrl);
      toast({ title: "Link copied", message: `Share it to collect applications for ${job.title}.` });
    } catch {
      toast({ type: "error", title: "Could not copy", message: "Open the role and copy the link from there." });
    }
  };

  const duplicate = async (job) => {
    const copy = await actions.duplicate(job);
    if (copy && !actions.isError(copy)) navigate(`/company/jobs/${copy.id}/edit`);
  };

  // A draft the server refuses to publish (something is missing) opens in the form, where it can be completed.
  const publish = async (job) => {
    const result = await actions.publish(job);
    if (result && actions.isError(result) && result.error.status === 400) navigate(`/company/jobs/${job.id}/edit`);
  };

  const askReopen = (job) => {
    setReopenError("");
    setReopening(job);
  };

  const confirmDelete = async () => {
    const result = await actions.remove(confirm);
    if (result) setConfirm(null);
  };

  const confirmReopen = async (deadline) => {
    setReopenError("");
    const result = await actions.reopen(reopening, deadline);
    if (result && actions.isError(result)) setReopenError(result.error.fieldErrors?.deadline?.[0] || result.error.message);
    else if (result) setReopening(null);
  };

  const gone = list.error?.status === 404 && page > 1;
  const chips = [
    department && { label: department, onRemove: () => reset(setDepartment)("") },
    type && { label: employmentLabel(type), onRemove: () => reset(setType)("") },
  ].filter(Boolean);

  return (
    <div>
      <PageHeader title="Roles" actions={canEdit && <Link to={ROUTES.COMPANY.JOB_CREATE} className="btn-primary"><Plus size={16} /> Post a role</Link>} />

      <Tabs value={tab} onChange={reset(setTab)} options={TABS.map((t) => ({ ...t, count: counts.data ? c[t.value] : undefined }))} />
      <div className="mb-4 mt-4">
        <FilterBar value={query} onChange={reset(setQuery)} placeholder="Search by title" chips={chips} onClear={clearFilters}>
          <Select label="Department" value={department} onChange={reset(setDepartment)} options={[{ value: "", label: "All departments" }, ...(departments.data || []).map((d) => ({ value: d, label: d }))]} className="sm:w-44" />
          <Select label="Employment type" value={type} onChange={reset(setType)} options={[{ value: "", label: "All types" }, ...EMPLOYMENT_TYPES]} className="sm:w-36" />
          <Select sort label="Order by" value={ordering} onChange={reset(setOrdering)} options={ORDERINGS} className="sm:w-44" />
        </FilterBar>
      </div>

      {list.status === "error" && (gone
        ? <Notice tone="danger" className="mb-4" title="That page no longer exists." action={<button type="button" onClick={() => setPage(1)} className="btn-secondary">Go to page 1</button>} />
        : <Notice tone="danger" className="mb-4" title={list.error.message} onRetry={refresh} />)}

      {loadingFirst ? (
        <PageState />
      ) : rows.length === 0 && list.status !== "error" ? (
        <EmptyState
          title={filtered ? "No roles match" : tab === "all" ? "No roles yet" : `No ${tab === "draft" ? "draft" : tab} roles`}
          message={filtered ? "Try a different search or filter." : "Every role you post gets its own application link and form."}
          action={filtered ? <button type="button" onClick={clearFilters} className="btn-secondary">Clear filters</button> : canEdit && tab !== "closed" ? <Link to={ROUTES.COMPANY.JOB_CREATE} className="btn-secondary">Post a role</Link> : null}
        />
      ) : rows.length > 0 && (
        <RowList aria-label="Roles" aria-busy={list.refreshing} className={`transition-opacity ${list.refreshing ? "opacity-60" : ""}`}>
          {rows.map((j) => (
            <RoleRow
              key={j.id}
              job={j}
              canEdit={canEdit}
              canManage={canManage}
              working={actions.busy.has(j.id)}
              onCopy={copyLink}
              onDuplicate={duplicate}
              onPublish={publish}
              onClose={actions.close}
              onReopen={askReopen}
              onDelete={setConfirm}
            />
          ))}
        </RowList>
      )}

      <Pager className="mt-4" page={page} onPage={setPage} pages={pages} hasNext={!!list.data?.hasNext} total={list.data?.count ? `${list.data.count} ${list.data.count === 1 ? "role" : "roles"}` : null} />

      {confirm && (
        <ActionDialog
          title={`Delete ${confirm.title}?`}
          message="This draft is removed for good. Published roles can't be deleted, only closed."
          confirmLabel="Delete draft"
          tone="danger"
          busy={actions.busy.has(confirm.id)}
          onConfirm={confirmDelete}
          onClose={() => setConfirm(null)}
        />
      )}
      {reopening && (
        <ReopenDialog title={reopening.title} busy={actions.busy.has(reopening.id)} error={reopenError} onConfirm={confirmReopen} onClose={() => setReopening(null)} />
      )}
    </div>
  );
}
