// The report of a finished sitting (Module 14). The numbers are final the moment the test is submitted; the AI words
// (strengths, weaknesses, advice) can arrive a few seconds later and this page picks them up by itself.
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, Check, CircleHelp, Clock, Lightbulb, Loader2, Play, RefreshCw, Sparkles, X } from "lucide-react";
import { Badge, Card, CardHeader, PageHeader, ScoreRing, StatTile } from "@/components/app/primitives";
import { Busy, Err, SkillBar } from "@/components/candidate/assessments/parts";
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

const List = ({ items, tone }) => (
  <ul className="mt-2 space-y-1.5">
    {items.map((text) => (
      <li key={text} className="flex gap-2 text-[13.5px] leading-relaxed text-stone-700">
        <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${tone}`} />
        {text}
      </li>
    ))}
  </ul>
);

function Review({ question }) {
  const r = RESULT[question.result];
  const Icon = r.icon;
  return (
    <li className="rounded-2xl border border-[var(--line)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[12px] font-semibold uppercase tracking-wide text-stone-400">Question {question.position}</span>
        <Badge tone="neutral">{question.topic}</Badge>
        <Badge tone={r.tone} className="ml-auto"><Icon size={12} /> {r.label}</Badge>
      </div>
      <p className="mt-2 whitespace-pre-line text-[14.5px] font-semibold leading-snug text-ink">{question.text}</p>
      <ol className="mt-3 space-y-2">
        {question.options.map((option, index) => {
          const isCorrect = index === question.correct_index;
          const isPicked = index === question.selected_index;
          const style = isCorrect ? "border-emerald-300 bg-emerald-50" : isPicked ? "border-red-300 bg-red-50" : "border-[var(--line)] bg-white";
          return (
            <li key={index} className={`flex items-start gap-3 rounded-xl border p-3 text-[13.5px] ${style}`}>
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[12px] font-bold text-stone-600 ring-1 ring-stone-200">{OPTION_LETTERS[index]}</span>
              <span className="flex-1 whitespace-pre-line pt-0.5 text-stone-800">{option}</span>
              {isCorrect && <span className="shrink-0 text-[11.5px] font-semibold text-emerald-700">Correct answer</span>}
              {isPicked && !isCorrect && <span className="shrink-0 text-[11.5px] font-semibold text-red-700">Your answer</span>}
              {isPicked && isCorrect && <span className="shrink-0 text-[11.5px] font-semibold text-emerald-700">· Your answer</span>}
            </li>
          );
        })}
      </ol>
      {question.selected_index == null && <p className="mt-2 text-[12.5px] text-stone-500">You did not answer this question.</p>}
      <div className="mt-3 rounded-xl bg-stone-50 p-3">
        <p className="text-[11.5px] font-semibold uppercase tracking-wide text-stone-400">Why</p>
        <p className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-stone-700">{question.explanation}</p>
      </div>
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
      <div className="space-y-4">
        <Err message={open ? "This test is still open. Finish it to see the report." : remote.error.status === 404 ? "This report was not found." : remote.error.message} onRetry={open ? undefined : remote.reload} />
        {open && <Link to={`/candidate/assessment-attempts/${id}/take`} className="btn-primary inline-flex"><Play size={15} /> Back to the test</Link>}
      </div>
    );
  }
  if (!r) return <Busy label="Loading the report" />;

  const s = r.summary;
  const ins = r.insights;
  const counts = { all: r.questions.length, ...Object.fromEntries(["incorrect", "unanswered", "correct"].map((k) => [k, r.questions.filter((q) => q.result === k).length])) };
  const prev = r.previous_attempt;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={`${r.job_role} · attempt ${r.number}`} title={<>{r.title} <em>report</em></>}
        subtitle={`${formatDate(r.submitted_at)} · ${difficultyLabel(r.difficulty)} · ${r.skills.join(", ")}`}
        actions={<><Link to="/candidate/assessments" className="btn-secondary">All assessments</Link><Link to={`/candidate/assessments/${r.assessment_id}`} className="btn-primary"><Play size={15} /> Retake</Link></>} />

      {r.auto_submitted && (
        <Card className="flex items-center gap-3 border-amber-200 bg-amber-50 p-4 text-[13px] text-amber-900">
          <Clock size={18} /> Time ran out, so the test was submitted for you with the answers you had given.
        </Card>
      )}

      <Card className="grid gap-6 p-6 sm:grid-cols-[auto_1fr] sm:items-center">
        <div className="mx-auto"><ScoreRing score={s.percentage ?? 0} label="%" size={140} /></div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile icon={Check} label="Correct" value={s.correct} hint={`of ${s.total_questions}`} />
          <StatTile icon={X} label="Incorrect" value={s.incorrect} />
          <StatTile icon={CircleHelp} label="Unanswered" value={s.unanswered} />
          <StatTile icon={Clock} label="Time taken" value={formatTaken(r.time_taken_seconds)} hint={`of ${r.duration_minutes} min`} />
        </div>
      </Card>
      <p className="-mt-3 text-[12.5px] text-stone-500">
        Marks: <strong className="text-ink">{s.marks}/{s.total_questions}</strong> · accuracy <strong className="text-ink">{formatScore(s.percentage)}</strong>
        {prev && <> · <span className={prev.change >= 0 ? "text-emerald-700" : "text-red-700"}>{formatChange(prev.change)} points</span> since attempt {prev.number} ({formatScore(prev.percentage)})</>}
      </p>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <CardHeader title="Skill-by-skill" subtitle={prev ? "The arrow is the change since the previous attempt." : "How you did in each area."} />
          <ul className="mt-2 divide-y divide-[var(--line)]">
            {r.skill_breakdown.map((k) => <SkillBar key={k.skill} {...k} change={k.change} />)}
          </ul>
        </Card>

        <Card className="p-6">
          <CardHeader icon={Sparkles} title="Strengths and weaknesses" />
          {waiting && <p className="mt-4 flex items-center gap-2 text-[13px] text-stone-500" role="status"><Loader2 size={16} className="animate-spin text-brand" /> Writing your feedback… this page updates by itself.</p>}
          {r.insights_status === "failed" && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 p-3 text-[13px] text-amber-900">
              <AlertTriangle size={16} /> <span className="flex-1">The written feedback could not be prepared. Your score and review above are complete.</span>
              <button type="button" onClick={retry} disabled={busy} className="btn-secondary !h-8 text-[12px]"><RefreshCw size={13} /> Try again</button>
            </div>
          )}
          {ins && <p className="mt-3 text-[13.5px] leading-relaxed text-stone-700">{ins.summary}</p>}
          {(ins?.strengths?.length || r.skill_levels.strong.length) > 0 && (
            <div className="mt-4"><p className="text-[12px] font-semibold uppercase tracking-wide text-emerald-700">Strengths</p>
              <List tone="bg-emerald-500" items={ins?.strengths?.length ? ins.strengths : r.skill_levels.strong.map((k) => `Strong result in ${k}`)} /></div>
          )}
          {(ins?.weaknesses?.length || r.skill_levels.weak.length) > 0 && (
            <div className="mt-4"><p className="text-[12px] font-semibold uppercase tracking-wide text-red-700">Weaknesses</p>
              <List tone="bg-red-500" items={ins?.weaknesses?.length ? ins.weaknesses : r.skill_levels.weak.map((k) => `Needs work: ${k}`)} /></div>
          )}
          {ins?.improvement_areas?.length > 0 && (
            <div className="mt-4"><p className="text-[12px] font-semibold uppercase tracking-wide text-amber-700">Areas to improve</p><List tone="bg-amber-500" items={ins.improvement_areas} /></div>
          )}
        </Card>
      </div>

      <Card className="p-6">
        <CardHeader icon={Lightbulb} title="What to do next" />
        <p className="mt-3 rounded-xl bg-brand-soft p-3 text-[13.5px] text-ink">
          <strong>Suggested next level: {difficultyLabel(r.next_difficulty)}.</strong> {r.next_difficulty_reason}
        </p>
        {ins?.recommendations?.length > 0 && (
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {ins.recommendations.map((rec) => (
              <li key={rec.topic} className="rounded-xl border border-[var(--line)] p-4">
                <p className="text-[14px] font-semibold text-ink">{rec.topic}</p>
                <p className="mt-2 text-[12px] font-semibold uppercase tracking-wide text-stone-400">Study</p>
                <p className="text-[13.5px] text-stone-700">{rec.study}</p>
                <p className="mt-2 text-[12px] font-semibold uppercase tracking-wide text-stone-400">Practise</p>
                <p className="text-[13.5px] text-stone-700">{rec.practice}</p>
              </li>
            ))}
          </ul>
        )}
        {ins?.interview_focus?.length > 0 && (
          <div className="mt-4"><p className="text-[12px] font-semibold uppercase tracking-wide text-stone-400">Focus on these before an interview</p>
            <div className="mt-2 flex flex-wrap gap-1.5">{ins.interview_focus.map((k) => <Badge key={k} tone="brand">{k}</Badge>)}</div></div>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Link to={`/candidate/assessments/${r.assessment_id}`} className="btn-primary">Retake this test</Link>
          <Link to="/candidate/assessments/new" className="btn-secondary">Create a new assessment</Link>
        </div>
      </Card>

      <Card className="p-6">
        <CardHeader title="Question-by-question review" subtitle="Every question with the correct answer and why." />
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter questions">
          {REVIEW_FILTERS.map((f) => (
            <button key={f.value} type="button" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)} disabled={f.value !== "all" && !counts[f.value]}
              className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold disabled:opacity-40 ${filter === f.value ? "border-ink bg-ink text-white" : "border-[var(--line)] bg-white text-stone-600"}`}>
              {f.label} ({counts[f.value]})
            </button>
          ))}
        </div>
        <ol className="mt-4 space-y-3">{questions.map((q) => <Review key={q.id} question={q} />)}</ol>
      </Card>
    </div>
  );
}
