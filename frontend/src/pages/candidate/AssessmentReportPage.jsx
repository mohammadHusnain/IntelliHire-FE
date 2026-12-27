// The report of a finished sitting (Module 14). The numbers are final the moment the test is submitted; the AI words
// (strengths, weaknesses, advice) can arrive a few seconds later and this page picks them up by itself.
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Check, CircleHelp, X } from "lucide-react";
import { Badge, Card, CardHeader, FilterPills, Fold, Notice, PageHeader, PageState, ScoreRow, ScoreTile } from "@/components/app/primitives";
import { PointList, ReportCard, ReportPair, ReportTop, TileChange, TileFacts } from "@/components/candidate/ReportParts";
import { assessmentsApi as api } from "@/api/assessmentsApi";
import { useRemote } from "@/hooks/useRemote";
import { OPTION_LETTERS, difficultyLabel, formatChange, formatScore, formatTaken } from "@/lib/assessments";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";

const POLL_MS = 3000;
const REVIEW_FILTERS = [
  { value: "all", label: "All" },
  { value: "incorrect", label: "Incorrect" },
  { value: "unanswered", label: "Unanswered" },
  { value: "correct", label: "Correct" },
];
const RESULT = {
  correct: { label: "Correct", tone: "success", icon: Check },
  incorrect: { label: "Incorrect", tone: "danger", icon: X },
  unanswered: { label: "Unanswered", tone: "neutral", icon: CircleHelp },
};

function Review({ question }) {
  const r = RESULT[question.result];
  const Icon = r.icon;
  return (
    <li className="py-6 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-stone-500">
        <span>Question {question.position}</span>
        <span>{question.topic}</span>
        <Badge tone={r.tone} className="ml-auto"><Icon size={14} aria-hidden /> {r.label}</Badge>
      </div>
      <p className="mt-2 max-w-[68ch] whitespace-pre-line text-[16px] font-medium leading-6 text-ink">{question.text}</p>
      <ol className="mt-4 space-y-2">
        {question.options.map((option, index) => {
          const isCorrect = index === question.correct_index;
          const isPicked = index === question.selected_index;
          const style = isCorrect ? "border-emerald-300 bg-emerald-50" : isPicked ? "border-red-300 bg-red-50" : "border-[var(--line)]";
          return (
            <li key={index} className={`flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-xl border px-3 py-2.5 text-[14px] leading-6 ${style}`}>
              <span className="w-4 shrink-0 font-semibold text-stone-500">{OPTION_LETTERS[index]}</span>
              <span className="min-w-0 flex-1 basis-40 whitespace-pre-line text-ink [overflow-wrap:anywhere]">{option}</span>
              {isPicked && <span className={`shrink-0 text-[13px] font-medium ${isCorrect ? "text-emerald-700" : "text-red-700"}`}>Your answer</span>}
              {isCorrect && <span className="shrink-0 text-[13px] font-medium text-emerald-700">Correct answer</span>}
            </li>
          );
        })}
      </ol>
      {question.selected_index == null && <p className="mt-3 text-[14px] text-stone-500">You did not answer this question.</p>}
      <p className="mt-4 text-[14px] font-medium leading-6 text-ink">Why</p>
      <p className="max-w-[68ch] whitespace-pre-line text-[14px] leading-6 text-stone-700">{question.explanation}</p>
    </li>
  );
}

export default function AssessmentReportPage() {
  const { id } = useParams();
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("all");
  const remote = useRemote((o) => api.report(id, o), [id, version]);
  const r = remote.data;
  const waiting = r?.insights_status === "generating";

  // The AI words can arrive after the numbers: look again every few seconds until they do.
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => setVersion((v) => v + 1), POLL_MS);
    return () => clearTimeout(timer);
  }, [waiting, version]);

  const questions = useMemo(() => (r ? r.questions.filter((q) => filter === "all" || q.result === filter) : []), [r, filter]);

  const retry = async () => {
    setBusy(true);
    try {
      await api.retryInsights(id);
      toast({ title: "Asking the AI again" });
      setVersion((v) => v + 1);
    } catch (e) {
      toast({ type: "error", title: "Could not retry", message: e.message });
    } finally {
      setBusy(false);
    }
  };

  if (remote.status === "error" && !r) {
    const open = remote.error.code === "attempt_in_progress";
    return (
      <PageState kind="error" title={open ? "Not finished yet" : undefined}
        message={open ? "This test is still open. Finish it to see the report." : remote.error.status === 404 ? "This report was not found." : remote.error.message}
        onRetry={open ? undefined : remote.reload}
        action={open ? <Link to={`/candidate/assessment-attempts/${id}/take`} className="btn-primary">Back to the test</Link> : <Link to="/candidate/assessments" className="btn-secondary">All assessments</Link>} />
    );
  }
  if (!r) return <PageState title="Loading the report" />;

  const s = r.summary;
  const ins = r.insights;
  const counts = { all: r.questions.length, ...Object.fromEntries(["incorrect", "unanswered", "correct"].map((k) => [k, r.questions.filter((q) => q.result === k).length])) };
  const prev = r.previous_attempt;
  const strengths = ins?.strengths?.length ? ins.strengths : r.skill_levels.strong.map((k) => `Strong result in ${k}`);
  const weaknesses = ins?.weaknesses?.length ? ins.weaknesses : r.skill_levels.weak.map((k) => `Needs work: ${k}`);

  return (
    <div className="space-y-6">
      <PageHeader title={`${r.title} report`} context={r.job_role}
        subtitle={`Attempt ${r.number}, ${formatDate(r.submitted_at)}. ${difficultyLabel(r.difficulty)}: ${r.skills.join(", ")}.`}
        actions={<><Link to="/candidate/assessments" className="btn-secondary">All assessments</Link><Link to={`/candidate/assessments/${r.assessment_id}`} className="btn-primary">Retake</Link></>} />

      {r.auto_submitted && <Notice tone="warning">Time ran out, so the test was submitted for you with the answers you had given.</Notice>}

      <ReportTop tile={(
        <ScoreTile label="Score" value={s.percentage ?? 0} note={`Marks: ${s.marks}/${s.total_questions} (${formatScore(s.percentage)})`}>
          <TileFacts items={[["Incorrect", s.incorrect], ["Unanswered", s.unanswered], ["Time taken", `${formatTaken(r.time_taken_seconds)} of ${r.duration_minutes} min`]]} />
          {prev && <TileChange>{prev.change === 0 ? "No change" : `${formatChange(prev.change)} points`} since attempt {prev.number} ({formatScore(prev.percentage)})</TileChange>}
        </ScoreTile>
      )}>
        <Card className="p-5 sm:p-6">
          <CardHeader title="Each skill" subtitle={prev ? "With the change since the previous attempt." : "How you did in each area."} />
          <ul className="mt-5 space-y-5">
            {r.skill_breakdown.map((k) => <ScoreRow key={k.skill} label={k.skill} value={k.percentage} text={formatScore(k.percentage)} detail={`${k.correct}/${k.total}`} change={k.change} />)}
          </ul>
        </Card>
      </ReportTop>

      {waiting && <Notice busy>Writing your feedback… this page updates by itself.</Notice>}
      {r.insights_status === "failed" && (
        <Notice tone="warning" action={<button type="button" onClick={retry} disabled={busy} className="btn-secondary">Try again</button>}>
          The written feedback could not be prepared. Your score and review are complete.
        </Notice>
      )}

      <ReportPair>
        <ReportCard title="What to do next">
          <p className="text-[14px] leading-6 text-stone-700"><strong className="font-semibold text-ink">Suggested next level: {difficultyLabel(r.next_difficulty)}.</strong> {r.next_difficulty_reason}</p>
          <PointList title="Weaknesses" items={weaknesses} />
          <PointList title="Areas to improve" items={ins?.improvement_areas} />
          <PointList title="Before an interview, focus on" items={ins?.interview_focus} />
          <Link to="/candidate/assessments/new" className="quiet-link inline-block">Create a new assessment</Link>
        </ReportCard>
        {(ins?.summary || strengths.length > 0) && (
          <ReportCard title="What went well">
            {ins?.summary && <p className="text-[14px] leading-6 text-stone-700">{ins.summary}</p>}
            <PointList title="Strengths" items={strengths} />
          </ReportCard>
        )}
      </ReportPair>

      {ins?.recommendations?.length > 0 && (
        <Card className="p-5 sm:p-6">
          <CardHeader title="Study plan" subtitle="What to read and what to practise, topic by topic." />
          <ul className="mt-4 divide-y divide-[var(--line)]">
            {ins.recommendations.map((rec) => (
              <li key={rec.topic} className="grid gap-x-6 gap-y-1 py-4 text-[14px] leading-6 last:pb-0 md:grid-cols-[minmax(0,200px)_minmax(0,1fr)_minmax(0,1fr)]">
                <p className="font-medium text-ink">{rec.topic}</p>
                <p className="text-stone-700"><span className="block text-[13px] text-stone-500">Study</span>{rec.study}</p>
                <p className="text-stone-700"><span className="block text-[13px] text-stone-500">Practise</span>{rec.practice}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Fold title="Every question" hint="Your answer, the correct answer and why.">
        <FilterPills label="Filter questions" value={filter} onChange={setFilter} options={REVIEW_FILTERS.map((f) => ({ value: f.value, label: `${f.label} (${counts[f.value]})`, disabled: f.value !== "all" && !counts[f.value] }))} />
        <ol className="mt-6 divide-y divide-[var(--line)]">{questions.map((q) => <Review key={q.id} question={q} />)}</ol>
      </Fold>
    </div>
  );
}
