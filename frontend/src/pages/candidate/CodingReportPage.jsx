// The report of one finished coding sitting (Module 15). Grading and the AI review arrive in the background, so the page
// looks again every few seconds until both are done. The score is the share of tests passed and is decided by the server;
// the AI review explains it but never changes it.
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Clock, Cpu, Loader2, RefreshCw, Target, TrendingDown, TrendingUp } from "lucide-react";
import { Badge, Card, CardHeader, PageHeader, StatTile } from "@/components/app/primitives";
import CodeEditor from "@/components/candidate/coding/CodeEditor";
import { Busy, CaseCard, Err, HiddenCase, Pre, ScoreBadge, Spinner } from "@/components/candidate/coding/parts";
import { codingApi as api } from "@/api/codingApi";
import { useRemote } from "@/hooks/useRemote";
import {
  QUALITY_LABEL, RATING_LABEL, difficultyLabel, formatMemory, formatMs, formatScore, formatTaken, gradingMessage, languageLabel, qualityTone, ratingTone,
} from "@/lib/coding";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";

const POLL_MS = 3000;

const List = ({ title, items, tone }) =>
  items?.length ? (
    <div>
      <p className={`text-[12px] font-semibold uppercase tracking-wide ${tone === "good" ? "text-emerald-700" : tone === "bad" ? "text-red-700" : "text-stone-500"}`}>{title}</p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13.5px] leading-relaxed text-stone-700">
        {items.map((item, i) => <li key={i}>{item}</li>)}
      </ul>
    </div>
  ) : null;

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
    if (remote.error.code === "attempt_in_progress") return <Busy label="Opening your sitting" />;
    return <Err message={remote.error.status === 404 ? "This report was not found." : remote.error.message} onRetry={remote.reload} />;
  }
  if (!r) return <Busy label="Loading your report" />;

  const s = r.summary;
  const perf = r.performance;
  const ai = r.insights;
  const visible = r.tests.filter((t) => t.visible);
  const hidden = r.tests.filter((t) => !t.visible);
  const prev = r.previous_attempt;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${languageLabel(r.language)} · ${difficultyLabel(r.difficulty)} · Attempt ${r.number}`}
        title={r.title}
        subtitle={`Submitted ${formatDate(r.submitted_at)}${r.auto_submitted ? " when the time ran out" : ""}`}
        actions={<><Link to="/candidate/coding" className="btn-secondary">All challenges</Link><Link to={`/candidate/coding/${r.challenge_id}`} className="btn-primary">Try again</Link></>}
      />

      {r.grading_status === "grading" && (
        <Card className="flex items-center gap-4 p-6"><Loader2 size={22} className="animate-spin text-brand" /><div>
          <p className="text-[15px] font-semibold text-ink">Running your code against every test…</p>
          <p className="mt-0.5 text-[13px] text-stone-500">This page updates by itself.</p></div></Card>
      )}

      {r.grading_status === "failed" && (
        <Card className="flex flex-wrap items-center gap-4 border-red-200 p-6">
          <AlertTriangle size={22} className="text-red-600" />
          <div className="min-w-0 flex-1"><p className="text-[15px] font-semibold text-ink">Your code could not be graded</p>
            <p className="mt-0.5 text-[13px] text-stone-500">{gradingMessage(r.grading_error)} Your code is saved and nothing was lost.</p></div>
          <button type="button" onClick={() => retry("grading")} disabled={busy === "grading"} className="btn-primary">
            {busy === "grading" ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Grade again
          </button>
        </Card>
      )}

      {s && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile icon={Target} label="Score" value={formatScore(s.percentage)} hint={`${s.tests_passed} of ${s.tests_total} tests passed`} />
            <StatTile icon={CheckCircle2} label="Visible tests" value={`${s.visible_passed}/${s.visible_total}`} hint={`Hidden: ${s.hidden_passed}/${s.hidden_total}`} />
            <StatTile icon={Clock} label="Time taken" value={formatTaken(r.time_taken_seconds)} hint={`of ${r.duration_minutes} min · ${r.runs_count} run${r.runs_count === 1 ? "" : "s"}`} />
            <StatTile icon={Cpu} label="Performance" value={perf ? RATING_LABEL[perf.rating] : "—"} hint={perf ? `Slowest ${formatMs(perf.max_time_ms)} of ${formatMs(perf.time_limit_ms)}` : undefined} />
          </div>

          <Card className="space-y-3 p-6">
            <CardHeader title="How it went" />
            <div className="flex flex-wrap items-center gap-2">
              <ScoreBadge value={s.percentage} />
              {perf && <Badge tone={ratingTone(perf.rating)}>{RATING_LABEL[perf.rating]}</Badge>}
              {r.auto_submitted && <Badge tone="warning">Submitted when time ran out</Badge>}
              {prev && (
                <Badge tone={prev.change > 0 ? "success" : prev.change < 0 ? "danger" : "neutral"}>
                  {prev.change > 0 ? <TrendingUp size={12} className="mr-1 inline" /> : prev.change < 0 ? <TrendingDown size={12} className="mr-1 inline" /> : null}
                  {prev.change === 0 ? "Same as" : `${prev.change > 0 ? "+" : ""}${Math.round(prev.change * 10) / 10} points vs`} attempt {prev.number}
                </Badge>
              )}
            </div>
            {perf && (
              <p className="text-[13px] text-stone-600">
                Average {formatMs(perf.average_time_ms)} per test, slowest {formatMs(perf.max_time_ms)} against a limit of {formatMs(perf.time_limit_ms)}.
                {perf.max_memory_kb != null ? ` Peak memory ${formatMemory(perf.max_memory_kb)} of ${formatMemory(perf.memory_limit_kb)}.` : " Memory use is not reported by this server."}
              </p>
            )}
            {r.next_difficulty && (
              <p className="text-[13px] text-stone-600">
                <strong>Suggested next level: {difficultyLabel(r.next_difficulty)}.</strong> {r.next_difficulty_reason}
                {" "}<Link to="/candidate/coding/new" className="font-semibold text-brand underline">New challenge</Link>
              </p>
            )}
          </Card>
        </>
      )}

      {r.compile_error && (
        <Card className="space-y-2 border-red-200 p-6">
          <CardHeader title="Your code did not compile" subtitle="Every test failed for this reason." />
          <Pre label="Compiler output" tone="error">{r.compile_error}</Pre>
        </Card>
      )}

      <Card className="space-y-3 p-6">
        <CardHeader title="The problem" />
        <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-stone-700">{r.statement}</p>
        {r.sql_schema && <Pre label="Tables">{r.sql_schema}</Pre>}
      </Card>

      {r.tests.length > 0 && (
        <Card className="space-y-4 p-6">
          <CardHeader title="Tests" subtitle="Visible tests show the data. Hidden tests show only the verdict and the time, so they stay fair for a retake." />
          <ul className="space-y-2">{visible.map((t, i) => <CaseCard key={t.id} result={t} number={i + 1} />)}</ul>
          {hidden.length > 0 && <ul className="space-y-2">{hidden.map((t, i) => <HiddenCase key={t.id} result={t} number={i + 1} />)}</ul>}
        </Card>
      )}

      <Card className="space-y-3 p-6">
        <CardHeader title="Your submitted code" />
        <CodeEditor value={r.code} mode={r.editor} readOnly label="Submitted code" height="280px" />
      </Card>

      {r.runs.length > 0 && (
        <Card className="p-6">
          <CardHeader title="Your runs" subtitle="Every time you pressed Run during the sitting, oldest first." />
          <ol className="mt-3 divide-y divide-[var(--line)] text-[13px]">
            {r.runs.map((run, i) => (
              <li key={i} className="flex flex-wrap items-center gap-3 py-2">
                <span className="w-8 font-semibold text-ink">#{i + 1}</span>
                <span className="text-stone-500">{formatDate(run.at, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
                <span className="flex-1 text-stone-600">{run.kind === "custom" ? "Own input" : `${run.passed}/${run.total} visible tests`}</span>
                <Badge tone={run.outcome === "passed" || run.outcome === "ok" ? "success" : "danger"}>{run.outcome.replace(/_/g, " ")}</Badge>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {r.insights_status === "generating" && <Card className="p-6"><Spinner label="The AI is reviewing your code…" /></Card>}
      {r.insights_status === "failed" && (
        <Card className="flex flex-wrap items-center gap-3 p-6">
          <p className="min-w-0 flex-1 text-[13.5px] text-stone-600">The AI review could not be written. Your score is not affected.</p>
          <button type="button" onClick={() => retry("insights")} disabled={busy === "insights"} className="btn-secondary">
            {busy === "insights" ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Try again
          </button>
        </Card>
      )}

      {ai && (
        <Card className="space-y-5 p-6">
          <CardHeader title="AI review" subtitle="An explanation of your approach. It never changes your score." />
          <p className="text-[14px] leading-relaxed text-stone-700">{ai.summary}</p>
          {ai.correctness && <p className="text-[13.5px] leading-relaxed text-stone-600">{ai.correctness}</p>}
          <div className="flex flex-wrap items-center gap-3 text-[13px] text-stone-600">
            <Badge tone={qualityTone(ai.code_quality.rating)}>Code quality: {QUALITY_LABEL[ai.code_quality.rating] || ai.code_quality.rating}</Badge>
            <span>Time {ai.complexity.time || "—"} · Space {ai.complexity.space || "—"} <span className="text-stone-400">(estimated by the AI)</span></span>
          </div>
          {ai.complexity.comment && <p className="text-[13px] text-stone-500">{ai.complexity.comment}</p>}
          <List title="Code quality notes" items={ai.code_quality.notes} />
          <div className="grid gap-5 md:grid-cols-2">
            <List title="Strengths" items={ai.strengths} tone="good" />
            <List title="Weaknesses" items={ai.weaknesses} tone="bad" />
          </div>
          <List title="Optimisations" items={ai.optimizations} />
          <List title="Best practices" items={ai.best_practices} />
          {ai.alternative_solutions.length > 0 && (
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-wide text-stone-500">Other ways to solve it</p>
              <ul className="mt-2 space-y-3">
                {ai.alternative_solutions.map((alt, i) => (
                  <li key={i} className="rounded-xl border border-[var(--line)] p-3">
                    <p className="text-[13.5px] font-semibold text-ink">{alt.title}</p>
                    <p className="mt-1 text-[13px] leading-relaxed text-stone-600">{alt.description}</p>
                    {alt.code && <div className="mt-2"><Pre label="Example">{alt.code}</Pre></div>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <List title="Areas to improve" items={ai.improvement_areas} />
          <List title="Next steps" items={ai.next_steps} />
        </Card>
      )}
    </div>
  );
}
