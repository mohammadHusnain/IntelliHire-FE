import { Link } from "react-router-dom";
import { ChevronRight, Plus } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, PageHeader, PageState } from "@/components/app/primitives";
import CompanyBlocked from "@/components/company/CompanyBlocked";
import PipelineStrip from "@/components/company/dashboard/PipelineStrip";
import { companyApi, isBlocked } from "@/api/companyApi";
import { useRemote } from "@/hooks/useRemote";
import { statusLabel, statusTone } from "@/lib/applicationMap";
import { formatDate, relativeTime } from "@/lib/candidateStats";
import { canEditJobs } from "@/lib/jobMap";
import { useAuthStore } from "@/store/authStore";
import { ROUTES } from "@/config/routes";

const some = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What is waiting for a person, most urgent first. Everything here comes from the dashboard's own numbers. */
function waiting({ pipeline, jobs, team, company }) {
  return [
    pipeline.submitted > 0 && { key: "review", to: `${ROUTES.COMPANY.CANDIDATES}?stage=submitted`, title: `${some(pipeline.submitted, "new applicant")} to review`, hint: "Nobody has opened these yet." },
    pipeline.onHold > 0 && { key: "hold", to: `${ROUTES.COMPANY.CANDIDATES}?stage=on_hold`, title: `${some(pipeline.onHold, "candidate")} on hold`, hint: "Decide to go on or not." },
    jobs.draft > 0 && { key: "draft", to: `${ROUTES.COMPANY.JOBS}?tab=draft`, title: `${some(jobs.draft, "draft")} not published`, hint: "Candidates can't see a draft." },
    team.pendingInvitations > 0 && { key: "team", to: ROUTES.COMPANY.TEAM, title: some(team.pendingInvitations, "pending invitation"), hint: `${some(team.activeMembers, "person", "people")} on the team now.` },
    company.completion < 100 && { key: "profile", to: ROUTES.COMPANY.SETTINGS, title: `Your company profile is ${company.completion}% complete`, hint: "Website, description, headquarters, logo and size build candidates' trust." },
  ].filter(Boolean);
}

const rowClass = "row-hover flex min-h-[56px] items-center gap-4 px-5 py-2.5 focus-visible:!outline-offset-[-2px]";

/** Company dashboard: every block comes from GET /company/dashboard/. Nothing is invented; a block the data does not fill says so. */
export default function CompanyDashboardLive() {
  const user = useAuthStore((s) => s.user);
  const { data: d, error, status, reload } = useRemote((o) => companyApi.dashboard(o), []);

  if (isBlocked(error)) return <CompanyBlocked onRetry={reload} />;
  if (!d) return <PageState kind={status === "error" ? "error" : "loading"} message={error?.message} onRetry={error ? reload : undefined} />;

  const { jobs, applicants, pipeline, closingSoon, recent } = d;
  const empty = jobs.open + jobs.draft + jobs.closed === 0 && applicants.total === 0;
  const first = (user?.name || "").split(" ")[0];
  const todo = waiting(d);
  const counts = { submitted: pipeline.submitted, under_review: pipeline.underReview, shortlisted: pipeline.shortlisted, interview: pipeline.interview, selected: pipeline.selected, on_hold: pipeline.onHold, rejected: pipeline.rejected };

  return (
    <div>
      <PageHeader
        title={empty ? `Welcome${first ? `, ${first}` : ""}` : "Dashboard"}
        subtitle={empty ? "Post your first role to start receiving applicants." : `${some(jobs.open, "open role")}, ${jobs.draft} draft, ${jobs.closed} closed. ${some(applicants.newLast7Days, "new applicant")} in the last 7 days.`}
        actions={canEditJobs(user) && <Link to={ROUTES.COMPANY.JOB_CREATE} className="btn-primary"><Plus size={16} /> Post a role</Link>}
      />

      {applicants.total > 0
        ? <PipelineStrip counts={counts} total={applicants.total} />
        : <EmptyState title="No applicants yet" message="Candidates appear here as they apply to your roles." />}

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <Card className="min-w-0 lg:col-span-7">
          <CardHeader title="Needs you" className="px-5 pb-3 pt-5" />
          {todo.length ? (
            <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
              {todo.map((t) => (
                <li key={t.key}>
                  <Link to={t.to} className={rowClass}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-medium leading-5 text-ink">{t.title}</span>
                      <span className="block text-[13px] leading-5 text-stone-500">{t.hint}</span>
                    </span>
                    <ChevronRight size={16} aria-hidden className="shrink-0 text-stone-400" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="border-t border-[var(--line)] px-5 py-6 text-[14px] text-stone-600">Nothing is waiting for you.</p>}
        </Card>

        <Card className="min-w-0 lg:col-span-5">
          <CardHeader title="Closing soon" className="px-5 pb-3 pt-5" />
          {closingSoon.length ? (
            <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
              {closingSoon.map((j) => (
                <li key={j.id}>
                  <Link to={`/company/jobs/${j.id}/preview`} className={rowClass}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium leading-5 text-ink">{j.title}</span>
                      <span className="block text-[13px] leading-5 text-stone-500">Closes {formatDate(j.deadline)}</span>
                    </span>
                    <span className="shrink-0 text-[13px] tabular-nums text-stone-600">{some(j.applicationCount, "application")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="border-t border-[var(--line)] px-5 py-6 text-[14px]">
              <p className="text-ink">Nothing closing soon</p>
              <p className="mt-0.5 text-stone-500">Roles with a deadline in the next 7 days show up here.</p>
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Newest applicants" className="px-5 pb-3 pt-5" action={<Link to={ROUTES.COMPANY.CANDIDATES} className="quiet-link">All candidates</Link>} />
        {recent.length ? (
          <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {recent.map((a, i) => {
              const body = (
                <>
                  <span className="min-w-0 flex-1 sm:grid sm:grid-cols-2 sm:gap-4">
                    <span className="block truncate text-[14px] font-medium leading-5 text-ink">{a.candidateName}</span>
                    <span className="block truncate text-[13px] leading-5 text-stone-600">{a.jobTitle}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 sm:w-64 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>
                    <span className="text-[13px] leading-5 text-stone-500">{relativeTime(a.submittedAt)}</span>
                  </span>
                </>
              );
              return (
                <li key={a.id || `${a.candidateName}-${a.submittedAt}-${i}`}>
                  {a.id ? <Link to={`/company/candidates/${a.id}`} className={rowClass}>{body}</Link> : <div className={rowClass}>{body}</div>}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="border-t border-[var(--line)] px-5 py-6 text-[14px]">
            <p className="text-ink">No applications yet</p>
            <p className="mt-0.5 text-stone-500">Share your role&apos;s application link and candidates will appear here.</p>
          </div>
        )}
      </Card>
    </div>
  );
}
