import { Link } from "react-router-dom";
import { Card, CardHeader, EmptyState, PageHeader, PageState, ProgressBar, StatStrip, StatTile } from "@/components/app/primitives";
import CompanyBlocked from "@/components/company/CompanyBlocked";
import PipelineChart from "@/components/company/dashboard/PipelineChart";
import { companyApi, isBlocked } from "@/api/companyApi";
import { jobsApi } from "@/api/jobsApi";
import { useRemote } from "@/hooks/useRemote";
import { ROUTES } from "@/config/routes";

async function load({ signal }) {
  const [dashboard, roles] = await Promise.all([companyApi.dashboard({ signal }), jobsApi.list({ status: "all", ordering: "-applications_count", pageSize: 10 }, { signal })]);
  return { dashboard, roles: roles.results.filter((r) => r.applicationsCount > 0) };
}

/**
 * Analytics from what the backend really counts: volume, the pipeline by status and applications per role.
 * Trends over time, sources and match scores have no data behind them yet, so nothing is drawn for them.
 */
export default function CompanyAnalyticsLive() {
  const { status, data, error, reload } = useRemote((o) => load(o), []);
  if (isBlocked(error)) return <CompanyBlocked onRetry={reload} />;
  if (!data) return status === "error" ? <PageState kind="error" title="Couldn't load the analytics" message={error.message} onRetry={reload} /> : <PageState title="Loading analytics" />;

  const { jobs, applicants, pipeline } = data.dashboard;
  if (applicants.total === 0) {
    return (
      <div>
        <PageHeader title="Analytics" />
        <EmptyState title="Nothing to analyse yet" message="Once candidates apply to your roles you will see applicant volume, the pipeline and applications per role here." action={<Link to={ROUTES.COMPANY.JOBS} className="btn-primary">Go to roles</Link>} />
      </div>
    );
  }
  const counts = { ...pipeline, under_review: pipeline.underReview, on_hold: pipeline.onHold };
  const top = Math.max(1, ...data.roles.map((r) => r.applicationsCount));

  return (
    <div>
      <PageHeader title="Analytics" subtitle={`${applicants.total} ${applicants.total === 1 ? "application" : "applications"} across ${jobs.open + jobs.draft + jobs.closed} roles`} />
      <div className="space-y-6">
        <StatStrip>
          <StatTile label="Open roles" value={jobs.open} hint={`${jobs.draft} draft, ${jobs.closed} closed`} />
          <StatTile label="Applicants" value={applicants.total} hint={`${applicants.newLast7Days} in the last 7 days`} />
          <StatTile label="Shortlisted or beyond" value={pipeline.shortlisted + pipeline.interview + pipeline.selected} hint="shortlisted, interview or selected" />
          <StatTile label="Not proceeding" value={pipeline.rejected} hint={`${pipeline.onHold} on hold`} />
        </StatStrip>

        <div className="grid items-start gap-6 lg:grid-cols-12">
          <Card className="min-w-0 p-5 sm:p-6 lg:col-span-7">
            <CardHeader title="Pipeline" subtitle="Where every application is now" className="mb-5" />
            <PipelineChart counts={counts} total={applicants.total} />
          </Card>
          <Card className="min-w-0 p-5 sm:p-6 lg:col-span-5">
            <CardHeader title="Applications per role" subtitle="The roles with the most applications" className="mb-3" />
            <ol className="divide-y divide-[var(--line)]">
              {data.roles.map((r) => (
                <li key={r.id}>
                  <Link to={`/company/jobs/${r.id}/candidates`} className="-mx-2 block rounded-xl px-2 py-3 transition-colors hover:bg-stone-50">
                    <span className="flex items-baseline justify-between gap-4 text-[14px] leading-5">
                      <span className="min-w-0 truncate font-medium text-ink">{r.title}</span>
                      <span className="shrink-0 font-semibold tabular-nums text-ink">{r.applicationsCount}</span>
                    </span>
                    <ProgressBar className="mt-2 !h-1" value={(r.applicationsCount / top) * 100} />
                  </Link>
                </li>
              ))}
            </ol>
          </Card>
        </div>
        <p className="text-[13px] leading-5 text-stone-500">Trends over time, sources and match scores will appear here when they are available.</p>
      </div>
    </div>
  );
}
