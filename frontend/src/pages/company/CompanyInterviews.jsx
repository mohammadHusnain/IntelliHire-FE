// Interviews (Module 7). Two views of one list: every interview of the company (/company/interviews,
// GET /interviews/ with a role filter and search), or one role's (/company/jobs/:id/interviews,
// GET /jobs/<id>/interviews/). Each row opens the transcript and the KPI insights in place.
import { Fragment, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Loader2, MicOff } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader } from "@/components/app/primitives";
import { SearchField } from "@/components/admin/primitives";
import CompanyBlocked from "@/components/company/CompanyBlocked";
import InterviewDetail from "@/components/company/InterviewDetail";
import { interviewsApi } from "@/api/interviewsApi";
import { isBlocked } from "@/api/companyApi";
import { jobsApi } from "@/api/jobsApi";
import { useDebounced } from "@/hooks/useDebounced";
import { useRemote } from "@/hooks/useRemote";
import { formatDate } from "@/lib/candidateStats";
import { ROUTES } from "@/config/routes";

const KINDS = [["", "Any kind"], ["screening", "Screening"], ["technical", "Technical"]];
const STATUSES = ["invited", "in_progress", "interrupted", "completed", "incomplete", "evaluating", "evaluated", "evaluation_failed", "expired", "cancelled"];
const label = (v) => String(v || "").replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
const tone = (s) => (s === "evaluated" ? "success" : ["evaluation_failed", "expired", "cancelled"].includes(s) ? "danger" : ["invited", "in_progress", "interrupted"].includes(s) ? "warning" : "neutral");

function Detail({ sessionId }) {
  const remote = useRemote((o) => interviewsApi.get(sessionId, o), [sessionId]);
  if (remote.status === "loading" && !remote.data) return <p className="flex items-center gap-2 py-4 text-[13px] text-stone-500"><Loader2 size={14} className="animate-spin" /> Loading the interview</p>;
  if (remote.status === "error") return <p role="alert" className="py-3 text-[12.5px] text-red-700">{remote.error.message}</p>;
  return <InterviewDetail value={remote.data} />;
}

export default function CompanyInterviews() {
  const { id } = useParams();
  const companyWide = !id;
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [jobFilter, setJobFilter] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState("");
  const search = useDebounced(q);
  const job = useRemote((o) => (companyWide ? Promise.resolve(null) : jobsApi.get(id, o)), [id]);
  const roles = useRemote((o) => (companyWide ? jobsApi.list({ status: "all", pageSize: 100 }, o) : Promise.resolve(null)), [companyWide]);
  const list = useRemote(
    (o) => (companyWide
      ? interviewsApi.listCompany({ kind, status, job: jobFilter, search, page }, o)
      : interviewsApi.listForJob(id, { kind, status, page }, o)),
    [id, kind, status, jobFilter, search, page],
  );
  const rows = list.data?.results || [];
  const filtered = Boolean(kind || status || jobFilter || search);

  if (isBlocked(list.error) || isBlocked(job.error)) return <CompanyBlocked onRetry={list.reload} />;
  if (!companyWide && (job.error?.status === 404 || list.error?.status === 404)) {
    return <EmptyState icon={MicOff} title="Role not found" message="It may have been removed or belongs to another company." action={<Link to={ROUTES.COMPANY.JOBS} className="btn-primary">Back to roles</Link>} />;
  }
  const reset = (set) => (v) => { set(v); setPage(1); };
  const select = "h-11 rounded-xl border border-[var(--line)] bg-white px-3 text-[13px] font-semibold text-stone-600";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={companyWide ? "Hiring" : job.data?.title || "Role"}
        title={companyWide ? <>All <em>interviews</em></> : <>Role <em>interviews</em></>}
        subtitle={companyWide ? "Every screening and technical interview across your roles. Open one to read its transcript and insights." : "Every screening and technical interview sent for this role."}
        actions={companyWide ? null : <Link to={`/company/jobs/${id}/candidates`} className="btn-secondary"><ArrowLeft size={16} /> Applicants</Link>}
      />
      <div className="flex flex-wrap gap-2">
        {companyWide && <div className="min-w-[220px] flex-1"><SearchField value={q} onChange={reset(setQ)} placeholder="Search candidate or reference" /></div>}
        {companyWide && (
          <select aria-label="Role" value={jobFilter} onChange={(e) => reset(setJobFilter)(e.target.value)} className={select}>
            <option value="">Every role</option>
            {(roles.data?.results || []).map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
          </select>
        )}
        <select aria-label="Kind" value={kind} onChange={(e) => reset(setKind)(e.target.value)} className={select}>
          {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select aria-label="Status" value={status} onChange={(e) => reset(setStatus)(e.target.value)} className={select}>
          <option value="">Any status</option>
          {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
      </div>
      {list.status === "loading" && !list.data ? (
        <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-stone-500"><Loader2 size={18} className="animate-spin text-brand" /> Loading interviews</div>
      ) : list.status === "error" ? (
        <div role="alert" className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] text-red-800"><span className="flex-1">{list.error.message}</span><button type="button" onClick={list.reload} className="font-semibold underline">Retry</button></div>
      ) : rows.length === 0 ? (
        <EmptyState icon={MicOff} title={filtered ? "No interviews match" : "No interviews yet"} message={filtered ? "Change the filters." : "Invite a shortlisted candidate from their profile to start one."} />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-[13px]">
              <thead className="border-b border-[var(--line)] bg-stone-50/70 text-[11px] font-semibold uppercase text-stone-500">
                <tr>
                  <th className="px-4 py-3">Candidate</th>
                  {companyWide && <th className="px-4 py-3">Role</th>}
                  <th className="px-4 py-3">Kind</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Score</th><th className="px-4 py-3">Invited</th><th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {rows.map((s) => (
                  <Fragment key={s.id}>
                    <tr className="hover:bg-stone-50">
                      <td className="px-4 py-3"><p className="font-semibold text-ink">{s.application?.full_name}</p><p className="text-[11.5px] text-stone-500">{s.application?.reference}</p></td>
                      {companyWide && <td className="px-4 py-3 text-stone-600">{s.job?.title || s.role_title}</td>}
                      <td className="px-4 py-3 text-stone-600">{label(s.kind)}</td>
                      <td className="px-4 py-3"><Badge tone={tone(s.status)}>{label(s.status)}</Badge>{s.recommendation && <span className="ml-1.5 text-[11.5px] text-stone-500">{label(s.recommendation)}</span>}</td>
                      <td className="px-4 py-3 tabular-nums text-stone-600">{s.overall_score ?? "—"}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-stone-600">{formatDate(s.invited_at)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button type="button" onClick={() => setOpenId(openId === s.id ? "" : s.id)} aria-expanded={openId === s.id} className="btn-secondary mr-2 !h-8 !px-2.5 text-[11.5px]">
                          {openId === s.id ? <ChevronUp size={13} /> : <ChevronDown size={13} />} {openId === s.id ? "Hide" : "View"}
                        </button>
                        <Link to={`/company/candidates/${s.application?.id}`} className="btn-secondary !h-8 !px-2.5 text-[11.5px]">Open candidate</Link>
                      </td>
                    </tr>
                    {openId === s.id && (
                      <tr><td colSpan={companyWide ? 7 : 6} className="bg-stone-50/50 px-4 pb-4"><Detail sessionId={s.id} /></td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] px-4 py-3 text-[12.5px] text-stone-500">
            <span>{list.data.count} interview{list.data.count === 1 ? "" : "s"}</span>
            <div className="flex items-center gap-3">
              <button type="button" aria-label="Previous page" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} className="icon-btn flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] disabled:opacity-40"><ChevronLeft size={16} /></button>
              <span>Page {page}</span>
              <button type="button" aria-label="Next page" onClick={() => setPage((p) => p + 1)} disabled={!list.data.hasNext} className="icon-btn flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] disabled:opacity-40"><ChevronRight size={16} /></button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
