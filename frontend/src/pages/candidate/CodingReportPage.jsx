// The report of one finished coding sitting (Module 15). Grading and the AI review arrive in the background, so the page
// looks again every few seconds until both are done. The score is the share of tests passed and is decided by the server;
// the AI review explains it but never changes it.
import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Badge, Card, CardHeader, FactList, Fold, Notice, PageHeader, PageState, ScoreTile } from "@/components/app/primitives";
import { CaseCard, HiddenCase, Pre } from "@/components/candidate/coding/parts";
import { PointList, ReportCard, ReportPair, ReportTop, TileChange, TileFacts } from "@/components/candidate/ReportParts";
import { codingApi as api } from "@/api/codingApi";
import { useRemote } from "@/hooks/useRemote";
import {
  QUALITY_LABEL,
  RATING_LABEL,
  difficultyLabel,
  formatMemory,
  formatMs,
  formatTaken,
  gradingMessage,
  languageLabel,
  qualityTone,
  ratingTone,
} from "@/lib/coding";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";

const CodeEditor = lazy(() => import("@/components/candidate/coding/CodeEditor"));

const POLL_MS = 3000;

export default function CodingReportPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState("");
  const remote = useRemote((o) => api.report(id, o), [id, version]);
  const r = remote.data;
  const waiting = r && (r.grading_status === "grading" || r.insights_status === "generating");

  // The sitting may still be open (someone typed the address): send them back to the editor.
  useEffect(() => {
    if (remote.error?.code === "attempt_in_progress") navigate(`/candidate/coding-attempts/${id}/solve`, { replace: true });
  }, [remote.error, id, navigate]);

  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => setVersion((v) => v + 1), POLL_MS);
    return () => clearTimeout(timer);
  }, [waiting, version]);

  const retry = async (what) => {
    setBusy(what);
    try {
      await (what === "grading" ? api.retryGrading(id) : api.retryInsights(id));
      setVersion((v) => v + 1);
    } catch (e) {
      toast({ type: "error", title: "Could not try again", message: e.message });
    } finally {
      setBusy("");
    }
  };

  if (remote.status === "error" && !r) {
    if (remote.error.code === "attempt_in_progress") return <PageState title="Opening your sitting" />;
    return <PageState kind="error" message={remote.error.status === 404 ? "This report was not found." : remote.error.message} onRetry={remote.reload} action={<Link to="/candidate/coding" className="btn-secondary">All challenges</Link>} />;
  }
  if (!r) return <PageState title="Loading your report" />;

  const s = r.summary;
  const perf = r.performance;
  const ai = r.insights;
  const visible = r.tests.filter((t) => t.visible);
  const hidden = r.tests.filter((t) => !t.visible);
  const prev = r.previous_attempt;
  const grading = r.grading_status === "grading";
  const review = r.insights_status;

  const speed = perf && (
    <>
      <Badge tone={ratingTone(perf.rating)}>{RATING_LABEL[perf.rating]}</Badge>
      <span className="mt-1 block text-[13px] font-normal text-stone-500">Slowest {formatMs(perf.max_time_ms)} of {formatMs(perf.time_limit_ms)}, average {formatMs(perf.average_time_ms)}</span>
    </>
  );
  const memory = perf && (perf.max_memory_kb != null ? `${formatMemory(perf.max_memory_kb)} of ${formatMemory(perf.memory_limit_kb)}` : <span className="font-normal text-stone-500">Memory use is not reported by this server</span>);

  return (
    <div className="space-y-6">
      <PageHeader
        context={`${languageLabel(r.language)}, ${difficultyLabel(r.difficulty).toLowerCase()}`}
        title={r.title}
        subtitle={`Attempt ${r.number}, submitted ${formatDate(r.submitted_at)}${r.auto_submitted ? " when the time ran out" : ""}`}
        actions={<><Link to="/candidate/coding" className="btn-secondary">All challenges</Link><Link to={`/candidate/coding/${r.challenge_id}`} className="btn-primary">Try again</Link></>}
      />

      <ReportTop tile={(
        <ScoreTile label="Score" value={s?.percentage} empty={grading ? "Grading now" : "Not graded"} note={s && `${s.tests_passed} of ${s.tests_total} tests passed`}>
          {s && <TileFacts items={[["Visible tests", `${s.visible_passed}/${s.visible_total}`], ["Hidden tests", `${s.hidden_passed}/${s.hidden_total}`], ["Time taken", `${formatTaken(r.time_taken_seconds)} of ${r.duration_minutes} min`], ["Runs", r.runs_count]]} />}
          {s && prev && <TileChange>{prev.change === 0 ? "Same as" : `${prev.change > 0 ? "+" : ""}${Math.round(prev.change * 10) / 10} points vs`} attempt {prev.number}</TileChange>}
        </ScoreTile>
      )}>
        {grading && <Notice busy title="Running your code against every test…">This page updates by itself.</Notice>}
        {r.grading_status === "failed" && (
          <Notice tone="danger" title="Your code could not be graded" action={<button type="button" onClick={() => retry("grading")} disabled={busy === "grading"} className="btn-primary">{busy === "grading" && <Loader2 size={16} className="animate-spin" />} Grade again</button>}>
            {gradingMessage(r.grading_error)} Your code is saved and nothing was lost.
          </Notice>
        )}
        {r.compile_error && (
          <Card className="p-5 sm:p-6">
            <CardHeader title="Your code did not compile" subtitle="Every test failed for this reason." />
            <div className="mt-4"><Pre label="Compiler output" tone="error">{r.compile_error}</Pre></div>
          </Card>
        )}
        {(perf || ai) && (
          <Card className="p-5 sm:p-6">
            <CardHeader title="How the code did" subtitle={ai ? "Speed is measured. Quality and complexity are the AI's view, and never change your score." : undefined} />
            <FactList className="mt-4" items={[
              ["Speed", speed],
              ["Memory", memory],
              ["Quality", ai && <Badge tone={qualityTone(ai.code_quality.rating)}>Code quality: {QUALITY_LABEL[ai.code_quality.rating] || ai.code_quality.rating}</Badge>],
              ["Complexity", ai && (ai.complexity.time || ai.complexity.space) && `Time ${ai.complexity.time || "—"}, space ${ai.complexity.space || "—"}`],
            ]} />
            {ai?.complexity.comment && <p className="mt-3 text-[13px] leading-5 text-stone-500">{ai.complexity.comment}</p>}
          </Card>
        )}
        {review === "generating" && <Notice busy>The AI is reviewing your code…</Notice>}
        {review === "failed" && (
          <Notice tone="warning" action={<button type="button" onClick={() => retry("insights")} disabled={busy === "insights"} className="btn-secondary">{busy === "insights" && <Loader2 size={16} className="animate-spin" />} Try again</button>}>
            The AI review could not be written. Your score is not affected.
          </Notice>
        )}
      </ReportTop>

      <ReportPair>
        {(ai || r.next_difficulty) && (
          <ReportCard title="What to do next">
            {r.next_difficulty && <p className="text-[14px] leading-6 text-stone-700"><strong className="font-semibold text-ink">Suggested next level: {difficultyLabel(r.next_difficulty)}.</strong> {r.next_difficulty_reason}</p>}
            <PointList title="Weaknesses" items={ai?.weaknesses} />
            <PointList title="Areas to improve" items={ai?.improvement_areas} />
            <PointList title="Next steps" items={ai?.next_steps} />
            <Link to="/candidate/coding/new" className="quiet-link inline-block">New challenge</Link>
          </ReportCard>
        )}
        {ai && (
          <ReportCard title="What went well">
            <p className="text-[14px] leading-6 text-stone-700">{ai.summary}</p>
            {ai.correctness && <p className="text-[14px] leading-6 text-stone-700">{ai.correctness}</p>}
            <PointList title="Strengths" items={ai.strengths} />
          </ReportCard>
        )}
      </ReportPair>

      {ai && (
        <Fold title="Ideas for the code" hint="Quality, speed and other ways to solve it.">
          <div className="space-y-5">
            <PointList title="Code quality notes" items={ai.code_quality.notes} />
            <PointList title="Optimisations" items={ai.optimizations} />
            <PointList title="Best practices" items={ai.best_practices} />
            {ai.alternative_solutions.length > 0 && (
              <div>
                <p className="text-[14px] font-medium leading-6 text-ink">Other ways to solve it</p>
                <ul className="mt-2 divide-y divide-[var(--line)]">
                  {ai.alternative_solutions.map((alt, i) => (
                    <li key={i} className="py-4 first:pt-0 last:pb-0">
                      <p className="text-[14px] font-medium leading-6 text-ink">{alt.title}</p>
                      <p className="max-w-[72ch] text-[14px] leading-6 text-stone-700">{alt.description}</p>
                      {alt.code && <div className="mt-3"><Pre label="Example">{alt.code}</Pre></div>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Fold>
      )}

      {r.tests.length > 0 && (
        <Fold title="Tests" hint="Visible tests show the data. Hidden ones show only the verdict and the time, so a retake stays fair.">
          <ul className="divide-y divide-[var(--line)]">{visible.map((t, i) => <CaseCard key={t.id} result={t} number={i + 1} />)}</ul>
          {hidden.length > 0 && <ul className="mt-4 divide-y divide-[var(--line)] border-t border-[var(--line)] pt-2">{hidden.map((t, i) => <HiddenCase key={t.id} result={t} number={i + 1} />)}</ul>}
        </Fold>
      )}

      <Fold title="Your submitted code" lazy>
        <Suspense fallback={<p role="status" className="flex h-[280px] items-center justify-center gap-2 text-[14px] text-stone-500"><Loader2 size={16} aria-hidden className="animate-spin" /> Loading the code</p>}>
          <CodeEditor value={r.code} mode={r.editor} readOnly label="Submitted code" height="280px" />
        </Suspense>
      </Fold>

      <Fold title="The problem">
        <p className="max-w-[72ch] whitespace-pre-wrap text-[14px] leading-6 text-stone-700">{r.statement}</p>
        {r.sql_schema && <div className="mt-4"><Pre label="Tables">{r.sql_schema}</Pre></div>}
      </Fold>

      {r.runs.length > 0 && (
        <Fold title="Your runs" hint="Every time you pressed Run, oldest first.">
          <ol className="divide-y divide-[var(--line)] text-[14px]">
            {r.runs.map((run, i) => (
              <li key={i} className="flex min-h-[48px] flex-wrap items-center gap-x-4 gap-y-1 py-2">
                <span className="w-8 font-medium tabular-nums text-ink">#{i + 1}</span>
                <span className="tabular-nums text-stone-500">{formatDate(run.at, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
                <span className="flex-1 text-stone-700">{run.kind === "custom" ? "Own input" : `${run.passed}/${run.total} visible tests`}</span>
                <Badge tone={run.outcome === "passed" || run.outcome === "ok" ? "success" : "danger"} className="capitalize">{run.outcome.replace(/_/g, " ")}</Badge>
              </li>
            ))}
          </ol>
        </Fold>
      )}
    </div>
  );
}
