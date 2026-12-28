// The candidate dashboard on real data: one next step, the last score, scores over time (Module 11), job applications
// (Module 10) and communities (Module 12). Nothing here is read from or written to browser storage; the profile fields
// come from the server through the candidate gate.
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Card, CardHeader, Notice, PageHeader, PageState, ScoreTile, TrendChart } from "@/components/app/primitives";
import CandidateApplicationOverview from "@/components/candidate/CandidateApplicationOverview";
import NextStep from "@/components/candidate/dashboard/NextStep";
import { useCandidateRecord } from "@/store/candidateStore";
import { mockInterviewApi } from "@/api/mockInterviewApi";
import { trackingApi } from "@/api/trackingApi";
import { candidateCommunitiesApi } from "@/api/candidateCommunitiesApi";
import { useRemote } from "@/hooks/useRemote";
import { formatDate, profileCompletion, relativeTime } from "@/lib/candidateStats";
import { nextStep } from "@/lib/nextStep";
import { verdictFor } from "@/lib/interview/evaluate";
import CompanyMark from "@/components/shared/CompanyMark";

const OPEN = ["invited", "in_progress", "interrupted"];
const DAY = 86400000;

function weekStart(time) {
  const d = new Date(time);
  d.setHours(0, 0, 0, 0);
  return d.getTime() - ((d.getDay() + 6) % 7) * DAY;
}

/** Sessions this week and consecutive weeks (ending this week or last) with at least one session, in words. */
function practiceRhythm(dates) {
  const weeks = new Set(dates.map((d) => weekStart(new Date(d).getTime())));
  const current = weekStart(Date.now());
  const thisWeek = dates.filter((d) => weekStart(new Date(d).getTime()) === current).length;
  let streak = 0;
  for (let w = weeks.has(current) ? current : current - 7 * DAY; weeks.has(w); w -= 7 * DAY) streak += 1;
  const words = `${thisWeek || "No"} practice interview${thisWeek === 1 ? "" : "s"} this week`;
  return streak > 1 ? `${words}, ${streak} weeks in a row` : words;
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

const settled = (remote) => remote.status !== "loading" || remote.data != null;

export default function CandidateDashboardLive() {
  const { profile } = useCandidateRecord();
  const history = useRemote((o) => mockInterviewApi.list({}, o), []);
  const progress = useRemote((o) => mockInterviewApi.progress(o), []);
  const applications = useRemote((o) => trackingApi.dashboard(o), []);
  const communities = useRemote((o) => candidateCommunitiesApi.mine(o), []);
  const rows = history.data?.results || [];
  const p = progress.data;
  const missing = useMemo(() => profileCompletion(profile).items.filter((i) => !i.done), [profile]);

  const first = (profile.fullName || "").split(" ")[0] || "there";
  const points = p?.scores_over_time || [];
  const lastThree = points.slice(-3).map((x) => x.score);
  const average = lastThree.length ? Math.round(lastThree.reduce((a, b) => a + b, 0) / lastThree.length) : 0;
  const latest = rows.find((r) => r.overall_score != null);
  const practiceReady = settled(history) && settled(progress);
  const failed = [history, progress].find((r) => r.status === "error" && !r.data);

  const step = practiceReady && settled(applications)
    ? nextStep({
        invitation: applications.data?.pendingInvitations[0],
        openSession: rows.find((r) => OPEN.includes(r.status)),
        scored: p?.scored_sessions || 0,
        weakest: Object.entries(p?.metric_averages || {}).sort((a, b) => a[1] - b[1])[0],
        missing: missing.length,
      })
    : null;

  return (
    <div className="space-y-8">
      <div>
        <PageHeader
          title={`${greeting()}, ${first}`}
          subtitle={average ? `Your last ${lastThree.length === 1 ? "practice interview scored" : `${lastThree.length} practice interviews average`} ${average} of 100. ${verdictFor(average).text}` : undefined}
        />
        {failed && <Notice tone="danger" className="mb-6" onRetry={failed.reload}>{failed.error.message}</Notice>}
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,320px)] lg:gap-6">
          <NextStep step={step} />
          {latest ? (
            <ScoreTile label="Last score" value={latest.overall_score} note={`${latest.role_title || "General"}, ${relativeTime(new Date(latest.date).getTime())}`}>
              <Link to={`/candidate/report/${latest.id}`} className="btn-on-dark w-full">Open report</Link>
            </ScoreTile>
          ) : (
            <ScoreTile label="Last score" value={null} empty={practiceReady ? "No score yet" : "Loading"} note="Your first score appears about a minute after your first practice interview." />
          )}
        </div>
      </div>

      {points.length > 1 && (
        <Card className="p-5 sm:p-6">
          <CardHeader title="Score over time" subtitle={practiceRhythm(rows.map((r) => r.date))} action={<Link to="/candidate/reports" className="quiet-link shrink-0">All reports</Link>} />
          <TrendChart points={points.map((x) => ({ label: formatDate(x.date, { day: "numeric", month: "short" }), value: x.score }))} height={220} />
        </Card>
      )}

      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,320px)] md:items-start lg:gap-6">
        <CandidateApplicationOverview summary={applications} />
        <div className="min-w-0 space-y-8">
          {missing.length > 0 && <ProfileLeft items={missing} />}
          <MyCommunities remote={communities} />
        </div>
      </div>
    </div>
  );
}

function ProfileLeft({ items }) {
  return (
    <section aria-labelledby="profile-left">
      <h2 id="profile-left" className="text-[16px] font-semibold leading-6 text-ink">Finish your profile</h2>
      <p className="text-[13px] leading-5 text-stone-500">{items.length === 1 ? "1 thing left" : `${items.length} things left`}</p>
      <ul className="mt-3 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)]">
        {items.map((it) => (
          <li key={it.key} className="first:[&>a]:rounded-t-2xl last:[&>a]:rounded-b-2xl">
            <Link to="/candidate/profile" className="row-hover flex min-h-[48px] items-center gap-3 px-4 text-[14px] text-ink">

              <span className="min-w-0 flex-1">{it.label}</span>
              <ChevronRight size={16} aria-hidden className="shrink-0 text-stone-400" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function MyCommunities({ remote }) {
  const joined = remote.data || [];
  return (
    <section aria-labelledby="my-communities">
      <div className="mb-3 flex items-end justify-between gap-4">
        <h2 id="my-communities" className="text-[16px] font-semibold leading-6 text-ink">Communities</h2>
        <Link to="/candidate/communities" className="quiet-link">Browse</Link>
      </div>
      {!settled(remote) && <PageState title="Loading" className="!p-6" />}
      {remote.status === "error" && !remote.data && <Notice tone="danger" onRetry={remote.reload}>{remote.error.message}</Notice>}
      {remote.data && joined.length === 0 && <p className="text-[14px] leading-6 text-stone-500">Companies share roles here with members only. You have not joined one yet.</p>}
      {joined.length > 0 && (
        <ul className="divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)]">
          {joined.slice(0, 3).map((c) => (
            <li key={c.id} className="first:[&>a]:rounded-t-2xl last:[&>a]:rounded-b-2xl">
              <Link to={`/candidate/communities/${c.id}`} className="row-hover flex items-center gap-3 px-4 py-3">
                <CompanyMark name={c.companyName} logo={c.companyLogo} size={36} />
                <span className="min-w-0">
                  <span className="block text-[14px] font-medium leading-5 text-ink">{c.name}</span>
                  <span className="block text-[13px] leading-5 text-stone-500">{c.companyName}, {c.memberCount} member{c.memberCount === 1 ? "" : "s"}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
