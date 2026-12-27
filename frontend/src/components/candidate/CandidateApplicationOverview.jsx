import { CalendarDays, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { trackingApi } from "@/api/trackingApi";
import { Badge, EmptyState, Notice, PageState, RowList } from "@/components/app/primitives";
import ApplicationRow from "@/components/candidate/ApplicationRow";
import { useRemote } from "@/hooks/useRemote";
import { USE_MOCK_API } from "@/config/env";

const NEWEST = 4;

/** The candidate's job applications on the dashboard: interviews waiting for an answer, then the newest applications. `summary` is trackingApi.dashboard. */
export default function CandidateApplicationOverview({ summary }) {
  const newest = useRemote((o) => (USE_MOCK_API ? Promise.resolve(null) : trackingApi.list({ page: 1, pageSize: NEWEST }, o)), []);
  if (USE_MOCK_API) return null;

  const data = summary.data;
  const invitations = data?.pendingInvitations || [];
  const rows = (newest.data?.results || []).filter((a) => !invitations.some((i) => i.applicationId === a.id));
  const counts = ["Submitted", "Reviewing", "Interview scheduled"].filter((k) => data?.counts[k]).map((k) => `${data.counts[k]} ${k.toLowerCase()}`);

  return (
    <section aria-labelledby="applications-title" className="min-w-0">
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <h2 id="applications-title" className="text-[16px] font-semibold leading-6 text-ink">Applications</h2>
          {data?.total > 0 && <p className="text-[13px] leading-5 text-stone-500"><span>{data.total}</span> in total{counts.length > 0 && `: ${counts.join(", ")}`}</p>}
        </div>
        {data?.total > 0 && <Link to="/candidate/applications" className="quiet-link shrink-0">View all</Link>}
      </div>

      {summary.status === "loading" && !data && <PageState title="Loading your applications" className="!p-10" />}
      {summary.status === "error" && !data && <Notice tone="danger" onRetry={summary.reload}>{summary.error.message}</Notice>}
      {data?.total === 0 && (
        <EmptyState className="!py-10" title="No applications yet" message="Jobs you apply for with your verified email appear here, with every step." action={<Link to="/candidate/applications" className="btn-secondary">Open application tracking</Link>} />
      )}

      {invitations.length > 0 && (
        <ul className="mb-3 space-y-3" aria-label="Interviews waiting">
          {invitations.map((invite) => (
            <li key={invite.applicationId}>
              <Link to={`/candidate/applications/${invite.applicationId}`} className="flex min-h-[var(--row)] flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-brand bg-brand-soft px-4 py-3 text-[14px] leading-5 sm:px-5">
                <CalendarDays size={18} aria-hidden className="shrink-0 text-ink" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-ink">{invite.jobTitle}</span>
                  <span className="block text-[13px] text-stone-600">{invite.companyName}</span>
                </span>
                <Badge tone="dark" className="capitalize">{invite.kind}</Badge>
                <ChevronRight size={18} aria-hidden className="shrink-0 text-ink" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && <RowList>{rows.map((a) => <ApplicationRow key={a.id} application={a} />)}</RowList>}
      {data?.total > 0 && newest.status === "error" && !newest.data && <Notice tone="danger" onRetry={newest.reload}>{newest.error.message}</Notice>}
    </section>
  );
}
