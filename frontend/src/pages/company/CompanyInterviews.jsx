// Interviews (Module 7). Two views of one list: every interview of the company (/company/interviews,
// GET /interviews/ with a role filter and search), or one role's (/company/jobs/:id/interviews,
// GET /jobs/<id>/interviews/). A row opens the transcript and the KPI insights beside the list.
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Badge, DataTable, Drawer, EmptyState, FilterBar, Notice, PageHeader, PageState, Pager, Select } from "@/components/app/primitives";
import CompanyBlocked from "@/components/company/CompanyBlocked";
import InterviewSession from "@/components/company/InterviewSession";
import { interviewsApi } from "@/api/interviewsApi";
import { isBlocked } from "@/api/companyApi";
import { jobsApi } from "@/api/jobsApi";
import { useDebounced } from "@/hooks/useDebounced";
import { useRemote } from "@/hooks/useRemote";
import { formatDate } from "@/lib/candidateStats";
import { SESSION_STATUSES, sessionTone, words } from "@/lib/interviewSessions";
import { ROUTES } from "@/config/routes";

const KINDS = [{ value: "", label: "Any kind" }, { value: "screening", label: "Screening" }, { value: "technical", label: "Technical" }];
const STATUSES = [{ value: "", label: "Any status" }, ...SESSION_STATUSES.map((value) => ({ value, label: words(value), tone: sessionTone(value) }))];

const Status = ({ s }) => (
  <span className="flex flex-wrap items-center gap-2">
    <Badge tone={sessionTone(s.status)}>{words(s.status)}</Badge>
    {s.recommendation && <span className="text-[13px] text-stone-500">{words(s.recommendation)}</span>}
  </span>
);

const columns = (companyWide, onOpen) => [
  {
    key: "name", label: "Candidate", className: "max-w-[260px]", cell: (s) => (
      <>
        <span className="block truncate font-medium leading-5 text-ink">{s.application?.full_name}</span>
        <span className="block truncate text-[13px] leading-5 text-stone-500">{s.application?.reference}</span>
      </>
    ),
  },
  companyWide && { key: "role", label: "Role", className: "max-w-[240px]", cell: (s) => <span className="block truncate text-stone-600">{s.job?.title || s.role_title}</span> },
  { key: "kind", label: "Kind", className: "text-stone-600", cell: (s) => words(s.kind) },
  { key: "status", label: "Status", cell: (s) => <Status s={s} /> },
  { key: "score", label: "Score", className: "text-right", cell: (s) => <span className="font-medium tabular-nums text-ink">{s.overall_score ?? "—"}</span> },
  { key: "invited", label: "Invited", className: "wide-only whitespace-nowrap text-stone-600", cell: (s) => formatDate(s.invited_at) },
  { key: "open", label: <span className="sr-only">Open</span>, className: "text-right", cell: (s) => <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(s); }} className="btn-ghost">View</button> },
].filter(Boolean);

export default function CompanyInterviews() {
  const { id } = useParams();
  const companyWide = !id;
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [jobFilter, setJobFilter] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [opened, setOpened] = useState(null);
  const search = useDebounced(q);
  const job = useRemote((o) => (companyWide ? Promise.resolve(null) : jobsApi.get(id, o)), [id]);
  const roles = useRemote((o) => (companyWide ? jobsApi.list({ status: "all", pageSize: 100 }, o) : Promise.resolve(null)), [companyWide]);
  const list = useRemote(
    (o) => (companyWide
      ? interviewsApi.listCompany({ kind, status, job: jobFilter, search, page }, o)
      : interviewsApi.listForJob(id, { kind, status, page }, o)),
    [id, kind, status, jobFilter, search, page],
  );
  const filtered = Boolean(kind || status || jobFilter || search);

  if (isBlocked(list.error) || isBlocked(job.error)) return <CompanyBlocked onRetry={list.reload} />;
  if (!companyWide && (job.error?.status === 404 || list.error?.status === 404)) {
    return <EmptyState title="Role not found" message="It may have been removed or belongs to another company." action={<Link to={ROUTES.COMPANY.JOBS} className="btn-primary">Back to roles</Link>} />;
  }

  const reset = (set) => (value) => {
    set(value);
    setPage(1);
  };
  const clear = () => [setKind, setStatus, setJobFilter, setQ].forEach((set) => reset(set)(""));
  const roleOptions = [{ value: "", label: "Every role" }, ...(roles.data?.results || []).map((r) => ({ value: r.id, label: r.title }))];
  const total = list.data?.count ?? 0;

  return (
    <div>
      <PageHeader
        back={companyWide ? undefined : { to: `/company/jobs/${id}/candidates`, label: "Candidates of this role" }}
        title="Interviews"
        context={job.data?.title}
        subtitle={companyWide ? "Every screening and technical interview across your roles." : "Every screening and technical interview sent for this role."}
      />
      <div className="space-y-4">
        <FilterBar value={q} onChange={companyWide ? reset(setQ) : undefined} placeholder="Search candidate or reference">
          {companyWide && <Select label="Role" value={jobFilter} onChange={reset(setJobFilter)} options={roleOptions} className="sm:w-48" />}
          <Select label="Kind" value={kind} onChange={reset(setKind)} options={KINDS} className="sm:w-36" />
          <Select label="Status" value={status} onChange={reset(setStatus)} options={STATUSES} className="sm:w-44" />
        </FilterBar>
        {list.status === "error" ? <Notice tone="danger" onRetry={list.reload}>{list.error.message}</Notice> : !list.data ? <PageState title="Loading interviews" /> : (
          <>
            <DataTable
              columns={columns(companyWide, setOpened)}
              rows={list.data.results}
              rowKey={(s) => s.id}
              onRowClick={setOpened}
              empty={filtered
                ? <EmptyState title="No interviews match" action={<button type="button" onClick={clear} className="btn-secondary">Clear filters</button>} />
                : <EmptyState title="No interviews yet" message="Invite a shortlisted candidate from their profile to start one." />}
              renderCard={(s) => (
                <button type="button" onClick={() => setOpened(s)} className="surface surface-hover flex w-full items-start justify-between gap-3 p-4 text-left">
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-medium leading-5 text-ink">{s.application?.full_name}</span>
                    <span className="block truncate text-[13px] leading-5 text-stone-500">{[words(s.kind), companyWide && (s.job?.title || s.role_title)].filter(Boolean).join(", ")}</span>
                    <span className="mt-2 block"><Status s={s} /></span>
                  </span>
                  {s.overall_score != null && <span className="text-[16px] font-semibold tabular-nums text-ink">{s.overall_score}</span>}
                </button>
              )}
            />
            {total > 0 && <Pager page={page} onPage={setPage} hasNext={!!list.data.hasNext} total={`${total} ${total === 1 ? "interview" : "interviews"}`} busy={list.status === "loading"} />}
          </>
        )}
      </div>
      {opened && (
        <Drawer
          title={opened.application?.full_name || "Interview"}
          subtitle={[`${words(opened.kind)} interview`, opened.job?.title || opened.role_title || job.data?.title].filter(Boolean).join(", ")}
          onClose={() => setOpened(null)}
          footer={<Link to={`/company/candidates/${opened.application?.id}`} className="btn-secondary w-full">Open candidate</Link>}
        >
          <InterviewSession id={opened.id} status={opened.status} />
        </Drawer>
      )}
    </div>
  );
}
