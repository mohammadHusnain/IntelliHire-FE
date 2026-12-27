// One assessment (Module 14): waits while the AI writes the questions, shows the instructions, starts (or resumes) a
// sitting, and lays the finished attempts side by side so the candidate can see what improved.
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Badge, Card, CardHeader, FactList, Notice, PageHeader, PageState, Row, RowList, ScoreMark, SideLayout } from "@/components/app/primitives";
import { StatusBadge } from "@/components/candidate/assessments/parts";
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
      <table className="w-full min-w-[420px] text-left tabular-nums text-[14px]">
        <thead>
          <tr className="border-b border-[var(--line)] text-[13px] text-stone-500">
            <th scope="col" className="py-2 pr-4 font-medium">Attempt</th>
            {ordered.map((a) => <th key={a.id} scope="col" className="px-3 py-2 font-medium">#{a.number}</th>)}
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

  const all = <Link to="/candidate/assessments" className="btn-secondary">All assessments</Link>;
  if (remote.status === "error" && !a) return <PageState kind="error" message={remote.error.status === 404 ? "This assessment was not found." : remote.error.message} onRetry={remote.reload} action={all} />;
  if (!a) return <PageState title="Loading the assessment" />;

  const ready = a.generation_status === "ready";
  const resuming = !!a.open_attempt_id;
  const askedMore = ready && a.generated_questions < a.question_count;

  const facts = (
    <Card className="p-5">
      <FactList items={[
        ["Questions", ready ? a.generated_questions : a.question_count],
        ["Time allowed", `${a.duration_minutes} min`],
        ["Level", difficultyLabel(a.difficulty)],
        ["Best score", a.best_score != null && formatScore(a.best_score)],
        ["Attempts", a.attempts_count || "Not taken yet"],
        ["Status", <StatusBadge key="s" status={a.status} />],
        ["Created", formatDate(a.created_at)],
      ]} />
    </Card>
  );
  const bar = ready && (
    <button type="button" onClick={start} disabled={busy === "start"} className="btn-primary btn-lg w-full">
      {busy === "start" && <Loader2 size={16} className="animate-spin" />} {resuming ? "Resume test" : a.attempts_count ? "Retake test" : "Start test"}
    </button>
  );

  return (
    <div>
      <PageHeader context={a.job_role} title={a.title} subtitle={a.skills.join(", ")} actions={all} />
      <SideLayout side={facts} bar={bar} first>
        {writing && <Notice busy title="Writing your questions…">This page updates by itself. Longer tests take a little longer. Your time does not start until you press Start.</Notice>}
        {a.generation_status === "failed" && (
          <Notice tone="danger" title="The questions could not be written" action={<button type="button" onClick={retry} disabled={busy === "retry"} className="btn-primary">{busy === "retry" && <Loader2 size={16} className="animate-spin" />} Try again</button>}>
            {generationMessage(a.generation_error)}
          </Notice>
        )}

        {ready && (
          <Card className="p-5 sm:p-6">
            <CardHeader title="Before you start" subtitle="Read this once. You can resume if you get disconnected." />
            <ul className="mt-4 max-w-[68ch] list-disc space-y-2 pl-5 text-[14px] leading-6 text-stone-700 marker:text-stone-400">
              <li>The countdown of <strong className="font-semibold text-ink">{a.duration_minutes} minutes</strong> starts when you press Start, and it runs on our server: closing the tab does not pause it.</li>
              <li>Each question has four options and exactly one is correct. You can change an answer until you submit.</li>
              <li>Your answers are saved as you go. When the time runs out the test is submitted for you with the answers you gave.</li>
              <li>Leaving a question blank counts as unanswered (no mark, no penalty beyond the missing mark).</li>
              <li>After you submit you get your score, every explanation, a skill-by-skill breakdown and advice on what to study next.</li>
            </ul>
            {askedMore && <p className="mt-4 text-[13px] leading-5 text-amber-700">Only {a.generated_questions} of the {a.question_count} questions you asked for could be written well, so this test has {a.generated_questions}.</p>}
          </Card>
        )}

        {a.attempts.length > 0 && (
          <section>
            <CardHeader title="Your attempts" subtitle="Newest first. Open one for the full report." className="mb-3" />
            <RowList>
              {a.attempts.map((t) => (
                <Row key={t.id} title={`Attempt ${t.number}`} to={`/candidate/assessment-attempts/${t.id}/report`} action="Report"
                  meta={`${formatDate(t.submitted_at || t.started_at)}, ${t.correct_count} of ${t.total_questions} correct, ${formatTaken(t.time_taken_seconds)}`}>
                  <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    {t.auto_submitted && <Badge tone="warning">Time ran out</Badge>}
                    <ScoreMark value={t.percentage} text={formatScore(t.percentage)} />
                  </span>
                </Row>
              ))}
            </RowList>
          </section>
        )}
        {a.attempts.length > 1 && (
          <Card className="p-5 sm:p-6">
            <h2 className="mb-3 text-[16px] font-semibold leading-6 text-ink">Compare attempts</h2>
            <CompareTable attempts={a.attempts} />
          </Card>
        )}

        {a.job_description && (
          <Card className="p-5 sm:p-6">
            <CardHeader title="Job description" />
            <p className="mt-3 max-w-[68ch] whitespace-pre-line text-[14px] leading-6 text-stone-700">{a.job_description}</p>
            {a.instructions && <><p className="mt-5 text-[14px] font-medium text-ink">Your instructions</p><p className="mt-1 max-w-[68ch] whitespace-pre-line text-[14px] leading-6 text-stone-700">{a.instructions}</p></>}
          </Card>
        )}
      </SideLayout>
    </div>
  );
}
