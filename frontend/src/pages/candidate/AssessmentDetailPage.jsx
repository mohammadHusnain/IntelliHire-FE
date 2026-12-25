// One assessment (Module 14): waits while the AI writes the questions, shows the instructions, starts (or resumes) a
// sitting, and lays the finished attempts side by side so the candidate can see what improved.
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, Clock, FileText, ListChecks, Loader2, Play, RefreshCw, Target } from "lucide-react";
import { Badge, Card, CardHeader, PageHeader, StatTile } from "@/components/app/primitives";
import { Busy, Err, ScoreBadge, StatusBadge } from "@/components/candidate/assessments/parts";
import { assessmentsApi as api } from "@/api/assessmentsApi";
import { useRemote } from "@/hooks/useRemote";
import { difficultyLabel, formatScore, formatTaken, generationMessage } from "@/lib/assessments";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";

const POLL_MS = 3000;

/** Skills down the side, attempts across the top: one glance shows which skills moved. */
function CompareTable({ attempts }) {
  const ordered = [...attempts].sort((a, b) => a.number - b.number);
  const skills = [];
  for (const a of ordered) for (const s of a.skill_breakdown) if (!skills.some((x) => x.toLowerCase() === s.skill.toLowerCase())) skills.push(s.skill);
  const cell = (a, skill) => a.skill_breakdown.find((s) => s.skill.toLowerCase() === skill.toLowerCase());
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] text-left text-[13px]">
        <thead>
          <tr className="border-b border-[var(--line)] text-[11.5px] uppercase tracking-wide text-stone-400">
            <th scope="col" className="py-2 pr-4 font-semibold">Attempt</th>
            {ordered.map((a) => <th key={a.id} scope="col" className="px-3 py-2 font-semibold">#{a.number}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--line)]">
          <tr>
            <th scope="row" className="py-2 pr-4 font-semibold text-ink">Overall</th>
            {ordered.map((a) => <td key={a.id} className="px-3 py-2 font-semibold text-ink">{formatScore(a.percentage)}</td>)}
          </tr>
          {skills.map((skill) => (
            <tr key={skill}>
              <th scope="row" className="py-2 pr-4 font-medium text-stone-700">{skill}</th>
              {ordered.map((a) => {
                const c = cell(a, skill);
                return <td key={a.id} className="px-3 py-2 text-stone-600">{c ? formatScore(c.percentage) : "—"}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AssessmentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState("");
  const remote = useRemote((o) => api.get(id, o), [id, version]);
  const a = remote.data;
  const writing = a?.generation_status === "generating";

  // While the questions are being written, look again every few seconds.
  useEffect(() => {
    if (!writing) return undefined;
    const timer = setTimeout(() => setVersion((v) => v + 1), POLL_MS);
    return () => clearTimeout(timer);
  }, [writing, version]);

  const start = async () => {
    setBusy("start");
    try {
      const sitting = await api.start(id);
      navigate(`/candidate/assessment-attempts/${sitting.id}/take`);
    } catch (e) {
      toast({ type: "error", title: "Could not start", message: e.message });
      setBusy("");
    }
  };

  const retry = async () => {
    setBusy("retry");
    try {
      await api.regenerate(id);
      setVersion((v) => v + 1);
    } catch (e) {
      toast({ type: "error", title: "Could not try again", message: e.code === "generation_in_progress" ? "Another assessment is still being written." : e.message });
    } finally {
      setBusy("");
    }
  };

  if (remote.status === "error" && !a) return <Err message={remote.error.status === 404 ? "This assessment was not found." : remote.error.message} onRetry={remote.reload} />;
  if (!a) return <Busy label="Loading the assessment" />;

  const ready = a.generation_status === "ready";
  const resuming = !!a.open_attempt_id;
  const best = a.best_score;
  const askedMore = ready && a.generated_questions < a.question_count;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={a.job_role} title={a.title} subtitle={a.skills.join(" · ")}
        actions={<><Link to="/candidate/assessments" className="btn-secondary">All assessments</Link>{ready && (
          <button type="button" onClick={start} disabled={busy === "start"} className="btn-primary">
            {busy === "start" ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />} {resuming ? "Resume test" : a.attempts_count ? "Retake test" : "Start test"}
          </button>
        )}</>} />

      {writing && (
        <Card className="flex items-center gap-4 p-6" role="status">
          <Loader2 size={22} className="animate-spin text-brand" />
          <div>
            <p className="text-[15px] font-semibold text-ink">Writing your questions…</p>
            <p className="mt-0.5 text-[13px] text-stone-500">This page updates by itself. Longer tests take a little longer. Your time does not start until you press Start.</p>
          </div>
        </Card>
      )}

      {a.generation_status === "failed" && (
        <Card className="flex flex-wrap items-center gap-4 border-red-200 p-6">
          <AlertTriangle size={22} className="text-red-600" />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-ink">The questions could not be written</p>
            <p className="mt-0.5 text-[13px] text-stone-500">{generationMessage(a.generation_error)}</p>
          </div>
          <button type="button" onClick={retry} disabled={busy === "retry"} className="btn-primary">
            {busy === "retry" ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Try again
          </button>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={ListChecks} label="Questions" value={ready ? a.generated_questions : a.question_count} hint={askedMore ? `${a.question_count} asked for` : "multiple choice"} />
        <StatTile icon={Clock} label="Time allowed" value={`${a.duration_minutes}`} suffix=" min" />
        <StatTile icon={Target} label="Difficulty" value={difficultyLabel(a.difficulty)} />
        <StatTile icon={FileText} label="Best score" value={best != null ? formatScore(best) : "—"} hint={a.attempts_count ? `${a.attempts_count} attempt${a.attempts_count === 1 ? "" : "s"}` : "Not taken yet"} />
      </div>

      {ready && (
        <Card className="p-6">
          <CardHeader title="Before you start" subtitle="Read this once; you can resume if you get disconnected." />
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-stone-600">
            <li>The countdown of <strong>{a.duration_minutes} minutes</strong> starts when you press Start, and it runs on our server: closing the tab does not pause it.</li>
            <li>Each question has four options and exactly one is correct. You can change an answer until you submit.</li>
            <li>Your answers are saved as you go. When the time runs out the test is submitted for you with the answers you gave.</li>
            <li>Leaving a question blank counts as unanswered (no mark, no penalty beyond the missing mark).</li>
            <li>After you submit you get your score, every explanation, a skill-by-skill breakdown and advice on what to study next.</li>
          </ul>
          {askedMore && <p className="mt-3 text-[12.5px] text-amber-700">Only {a.generated_questions} of the {a.question_count} questions you asked for could be written well, so this test has {a.generated_questions}.</p>}
        </Card>
      )}

      {a.job_description && (
        <Card className="p-6">
          <CardHeader title="Job description" />
          <p className="mt-2 whitespace-pre-line text-[13.5px] leading-relaxed text-stone-600">{a.job_description}</p>
          {a.instructions && <><p className="mt-4 text-[12px] font-semibold uppercase tracking-wide text-stone-400">Your instructions</p><p className="mt-1 whitespace-pre-line text-[13.5px] text-stone-600">{a.instructions}</p></>}
        </Card>
      )}

      {a.attempts.length > 0 && (
        <Card className="p-6">
          <CardHeader title="Your attempts" subtitle="Newest first. Open one for the full report." />
          <ul className="mt-3 divide-y divide-[var(--line)]">
            {a.attempts.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="w-16 text-[13px] font-semibold text-ink">Attempt {t.number}</span>
                <span className="min-w-0 flex-1 text-[12.5px] text-stone-500">
                  {formatDate(t.submitted_at || t.started_at)} · {t.correct_count}/{t.total_questions} correct · {formatTaken(t.time_taken_seconds)}
                </span>
                {t.auto_submitted && <Badge tone="warning">Time ran out</Badge>}
                <ScoreBadge value={t.percentage} />
                <Link to={`/candidate/assessment-attempts/${t.id}/report`} className="btn-secondary !h-8 !px-3 text-[12px]">Report</Link>
              </li>
            ))}
          </ul>
          {a.attempts.length > 1 && (
            <div className="mt-5">
              <p className="mb-2 text-[13px] font-semibold text-ink">Compare attempts</p>
              <CompareTable attempts={a.attempts} />
            </div>
          )}
        </Card>
      )}

      <p className="flex items-center gap-2 text-[12px] text-stone-400"><StatusBadge status={a.status} /> Created {formatDate(a.created_at)}</p>
    </div>
  );
}
