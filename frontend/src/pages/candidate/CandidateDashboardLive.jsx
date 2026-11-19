// The candidate dashboard on real data: practice history and progress (Module 11), the KPI averages from the
// interview insights, job applications (Module 10) and communities (Module 12). Nothing here is read from or
// written to browser storage; the profile fields come from the server through the candidate gate.
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Award, CheckCircle2, ChevronRight, Circle, FileBarChart2, Flame, Globe2, Lightbulb, Loader2, Mic, Target, TrendingUp, UserRound } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, ProgressBar, ScoreRing, StatTile, TrendChart } from "@/components/app/primitives";
import Reveal from "@/components/shared/Reveal";
import CandidateApplicationOverview from "@/components/candidate/CandidateApplicationOverview";
import { metricLabel } from "@/lib/interviewMetrics";
import { useCandidateRecord } from "@/store/candidateStore";
import { mockInterviewApi } from "@/api/mockInterviewApi";
import { candidateCommunitiesApi } from "@/api/candidateCommunitiesApi";
import { useRemote } from "@/hooks/useRemote";
import { formatDate, profileCompletion, relativeTime, toneFor } from "@/lib/candidateStats";
import { verdictFor } from "@/lib/interview/evaluate";

const OPEN = ["invited", "in_progress", "interrupted"];
const DAY = 86400000;
// What to practise next, by the weakest interview KPI.
const FOCUS_TIPS = {
  linguistic_ability: "Speak in short, complete sentences and slow down: clarity beats speed in a spoken interview.",
  confidence: "Replace 'I think' and 'maybe' with what you actually did. Pause instead of filling silence.",
  communication: "Lead with the answer, then the detail. Aim for 60 to 90 seconds per answer.",
  capability: "Talk through your reasoning: the options you weighed and why you chose one.",
  skills: "Name the specific tools and one trade-off you made in every technical answer.",
  relevance: "Tie each example back to the role you are practising for.",
};

function weekStart(time) {
  const d = new Date(time);
  d.setHours(0, 0, 0, 0);
  return d.getTime() - ((d.getDay() + 6) % 7) * DAY;
}

/** Sessions this week and consecutive weeks (ending this week or last) with at least one session. */
function practiceRhythm(dates) {
  const weeks = new Set(dates.map((d) => weekStart(new Date(d).getTime())));
  const current = weekStart(Date.now());
  const thisWeek = dates.filter((d) => weekStart(new Date(d).getTime()) === current).length;
  let streak = 0;
  for (let w = weeks.has(current) ? current : current - 7 * DAY; weeks.has(w); w -= 7 * DAY) streak += 1;
  return { thisWeek, streak };
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function CandidateDashboardLive() {
  const { profile } = useCandidateRecord();
  const history = useRemote((o) => mockInterviewApi.list({}, o), []);
  const progress = useRemote((o) => mockInterviewApi.progress(o), []);
  const communities = useRemote((o) => candidateCommunitiesApi.mine(o), []);
  const rows = useMemo(() => history.data?.results || [], [history.data]);
  const p = progress.data;
  const completion = useMemo(() => profileCompletion(profile), [profile]);

  const first = (profile.fullName || "").split(" ")[0] || "there";
  const role = profile.targetRole || "your target role";
  const scored = p?.scored_sessions || 0;
  const points = p?.scores_over_time || [];
  const scores = points.map((x) => x.score);
  const readiness = scores.length ? Math.round(scores.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, scores.length)) : 0;
  const average = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  const improvement = scores.length > 1 ? Math.round(scores[scores.length - 1] - scores[0]) : 0;
  const verdict = verdictFor(readiness);
  const kpis = Object.entries(p?.metric_averages || {});
  const weakest = kpis.length ? [...kpis].sort((a, b) => a[1] - b[1])[0][0] : null;
  const rhythm = practiceRhythm(rows.map((r) => r.date));
  const openSession = rows.find((r) => OPEN.includes(r.status));
  const latest = rows.find((r) => r.overall_score != null);
  const joined = communities.data || [];
  const loading = (history.status === "loading" && !history.data) || (progress.status === "loading" && !progress.data);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Reveal className="min-w-0 lg:col-span-8">
          <Card className="relative h-full overflow-hidden p-6 sm:p-8">
            <div aria-hidden className="bg-dot-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_top_right,#000_10%,transparent_60%)]" />
            <div className="relative flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0 max-w-xl">
                <p className="text-[14px] font-medium text-stone-500">{greeting()}, {first}</p>
                <h1 className="display mt-2 text-[30px] sm:text-[38px]">
                  {scored ? <>You are <em>{verdict.label.toLowerCase()}</em> for {role} interviews.</> : <>Let&apos;s run your <em>first practice</em> interview.</>}
                </h1>
                <p className="mt-3 text-[15px] leading-relaxed text-stone-500">
                  {scored
                    ? `${verdict.text}${weakest ? ` Focus next on ${metricLabel(weakest).toLowerCase()}.` : ""}`
                    : "A 3-minute spoken interview with an AI interviewer, tailored to your field and stack, then a report scored on language, confidence, communication, skills and more."}
                </p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                  {openSession ? (
                    <Link to={`/candidate/interview/room?s=${openSession.id}`} className="btn-primary btn-lg"><Mic size={17} /> Resume interview</Link>
                  ) : (
                    <Link to="/candidate/interview/setup" className="btn-primary btn-lg"><Mic size={17} /> Start interview</Link>
                  )}
                  {latest ? (
                    <Link to={`/candidate/report/${latest.id}`} className="btn-secondary btn-lg">Latest report <ArrowRight size={16} className="btn-arrow" /></Link>
                  ) : (
                    <Link to="/candidate/profile" className="btn-secondary btn-lg">Complete profile</Link>
                  )}
                </div>
              </div>
              {scored > 0 && (
                <div className="flex shrink-0 flex-col items-center gap-2 self-center">
                  <ScoreRing score={readiness} size={148} stroke={11} label="readiness" />
                  <Badge tone={toneFor(readiness)}>Last {Math.min(3, scored)} sessions</Badge>
                </div>
              )}
            </div>
          </Card>
        </Reveal>
        <Reveal delay={100} className="min-w-0 lg:col-span-4">
          <Card className="flex h-full flex-col p-6">
            <CardHeader icon={Flame} title="Practice rhythm" subtitle="From your practice history" />
            <p className="mt-6 font-display text-[40px] font-semibold leading-none text-ink tabular-nums">{rhythm.thisWeek}</p>
            <p className="mt-1 text-[13.5px] text-stone-500">practice interview{rhythm.thisWeek === 1 ? "" : "s"} this week</p>
            <div className="mt-auto flex items-center gap-3 rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 p-4">
              <Flame size={20} className={rhythm.streak ? "text-orange-500" : "text-stone-300"} />
              <div>
                <p className="text-[15px] font-semibold text-ink">{rhythm.streak} week{rhythm.streak === 1 ? "" : "s"} streak</p>
                <p className="text-[12.5px] text-stone-500">{rhythm.streak ? "Practise this week to keep it going." : "Complete an interview to start one."}</p>
              </div>
            </div>
          </Card>
        </Reveal>
      </div>

      <CandidateApplicationOverview />

      {loading ? (
        <p className="flex items-center justify-center gap-2 py-8 text-[13px] text-stone-500"><Loader2 size={16} className="animate-spin text-brand" /> Loading your practice history</p>
      ) : scored > 0 && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile icon={Mic} label="Scored interviews" value={scored} />
            <StatTile icon={TrendingUp} label="Average score" value={average} suffix="/100" delta={improvement || null} hint={improvement ? "since your first" : undefined} delay={60} />
            <StatTile icon={Award} label="Best score" value={p.best_score} suffix="/100" delay={120} />
            <StatTile icon={Target} label="Trend" value={p.trend || "—"} hint={p.trend ? undefined : "Needs 4 scored sessions"} delay={180} />
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Reveal className="min-w-0 lg:col-span-8">
              <Card className="h-full p-6">
                <CardHeader icon={TrendingUp} title="Score trend" subtitle={`${scored} scored interviews`}
                  action={<Link to="/candidate/reports" className="inline-flex items-center gap-1 text-[13px] font-semibold text-stone-500 hover:text-brand">All reports <ChevronRight size={15} /></Link>} />
                <div className="mt-6"><TrendChart points={points.map((x) => ({ label: formatDate(x.date, { day: "numeric", month: "short" }), value: x.score }))} height={220} /></div>
              </Card>
            </Reveal>
            <Reveal delay={100} className="min-w-0 lg:col-span-4">
              <Card className="flex h-full flex-col p-6">
                <CardHeader icon={Target} title="KPI breakdown" subtitle="Average of your last 10 scored interviews" />
                {kpis.length === 0 ? <p className="mt-5 text-[13px] text-stone-500">Your KPI scores appear after your next scored interview.</p> : (
                  <ul className="mt-6 space-y-4">
                    {kpis.map(([k, v]) => (
                      <li key={k}>
                        <div className="mb-1.5 flex justify-between text-[13px]">
                          <span className={`font-medium ${k === weakest ? "text-brand" : "text-stone-600"}`}>{metricLabel(k)}</span>
                          <span className="font-semibold tabular-nums text-ink">{v}/10</span>
                        </div>
                        <ProgressBar value={v * 10} tone={k === weakest ? "bg-brand" : "bg-ink"} />
                      </li>
                    ))}
                  </ul>
                )}
                {weakest && FOCUS_TIPS[weakest] && (
                  <div className="mt-auto rounded-2xl border border-brand/15 bg-brand-soft p-4">
                    <p className="flex items-center gap-2 text-[13px] font-semibold text-ink"><Lightbulb size={15} className="text-brand" /> Focus next: {metricLabel(weakest)}</p>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-stone-600">{FOCUS_TIPS[weakest]}</p>
                  </div>
                )}
              </Card>
            </Reveal>
          </div>
        </>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Reveal className="min-w-0 lg:col-span-8">
          <Card className="h-full p-6">
            <CardHeader icon={FileBarChart2} title="Recent interviews" subtitle={rows.length ? "Open any session for the full report" : "Your sessions will appear here"}
              action={rows.length > 0 && <Link to="/candidate/reports" className="inline-flex items-center gap-1 text-[13px] font-semibold text-stone-500 hover:text-brand">View all <ChevronRight size={15} /></Link>} />
            {history.status === "error" && <p role="alert" className="mt-4 text-[12.5px] text-red-700">{history.error.message}</p>}
            {rows.length ? (
              <ul className="mt-5 divide-y divide-[var(--line)]">
                {rows.slice(0, 5).map((s) => (
                  <li key={s.id}>
                    <Link to={OPEN.includes(s.status) ? `/candidate/interview/room?s=${s.id}` : `/candidate/report/${s.id}`} className="group -mx-3 flex items-center gap-4 rounded-xl px-3 py-3.5 transition-colors hover:bg-stone-50">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-stone-100 font-display text-[17px] font-semibold tabular-nums text-ink">{s.overall_score != null ? Math.round(s.overall_score) : "—"}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-semibold text-ink">{s.role_title}</span>
                        <span className="mt-0.5 block text-[12.5px] text-stone-500">{relativeTime(new Date(s.date).getTime())} · {s.status.replaceAll("_", " ")}</span>
                      </span>
                      <ChevronRight size={17} className="shrink-0 text-stone-300 group-hover:text-brand" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : !loading && (
              <EmptyState className="mt-5" icon={Mic} title="No interviews yet" message="Your first practice takes 3 minutes. Your report is ready about a minute after you finish."
                action={<Link to="/candidate/interview/setup" className="btn-primary">Start interview <ArrowRight size={15} className="btn-arrow" /></Link>} />
            )}
          </Card>
        </Reveal>

        <div className="min-w-0 space-y-6 lg:col-span-4">
          {completion.percent < 100 && (
            <Reveal delay={80}>
              <Card className="p-6">
                <CardHeader icon={UserRound} title="Profile checklist" subtitle={`${completion.percent}% complete`} action={<ScoreRing score={completion.percent} size={44} stroke={5} label="" color="#F04E23" />} />
                <ul className="mt-5 space-y-1">
                  {completion.items.map((it) => (
                    <li key={it.key}>
                      <Link to="/candidate/profile" className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13.5px] ${it.done ? "text-stone-400 line-through" : "text-stone-700 hover:bg-stone-50 hover:text-ink"}`}>
                        {it.done ? <CheckCircle2 size={16} className="text-emerald-500" /> : <Circle size={16} className="text-stone-300" />}
                        {it.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            </Reveal>
          )}
          <Reveal delay={140}>
            <Card className="p-6">
              <CardHeader icon={Globe2} title="Communities" subtitle={joined.length ? `Member of ${joined.length}` : "Find your people"}
                action={<Link to="/candidate/communities" className="text-[12.5px] font-semibold text-stone-500 hover:text-brand">Browse</Link>} />
              {communities.status === "error" && <p role="alert" className="mt-4 text-[12.5px] text-red-700">{communities.error.message}</p>}
              {joined.length === 0 ? (
                <Link to="/candidate/communities" className="mt-5 flex items-center gap-3 rounded-xl border border-dashed border-stone-300 p-3 text-[13.5px] font-semibold text-ink hover:border-brand/40 hover:bg-brand-soft/40">
                  Discover talent communities <ArrowRight size={15} className="ml-auto text-stone-400" />
                </Link>
              ) : (
                <ul className="mt-5 space-y-2">
                  {joined.slice(0, 3).map((c) => (
                    <li key={c.id}>
                      <Link to="/candidate/communities" className="flex items-center gap-3 rounded-xl border border-[var(--line)] p-2.5 hover:bg-stone-50">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink text-[12px] font-bold text-white">{c.name.slice(0, 2).toUpperCase()}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-semibold text-ink">{c.name}</span>
                          <span className="text-[12px] text-stone-500">{c.companyName} · {c.memberCount} member{c.memberCount === 1 ? "" : "s"}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </Reveal>
        </div>
      </div>
    </div>
  );
}
