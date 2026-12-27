// One coding challenge (Module 15): waits while the AI writes and checks the problem, shows the rules, starts (or
// resumes) a sitting, and lists the finished attempts so the candidate can see whether they improved.
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Badge, Card, CardHeader, FactList, Notice, PageHeader, PageState, Row, RowList, ScoreMark, SideLayout } from "@/components/app/primitives";
import { StatusBadge } from "@/components/candidate/coding/parts";
import { codingApi as api } from "@/api/codingApi";
import { useRemote } from "@/hooks/useRemote";
import { challengeTitle, difficultyLabel, formatScore, formatTaken, generationMessage, kindLabel, languageLabel, RATING_LABEL } from "@/lib/coding";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";

const POLL_MS = 3000;

export default function CodingDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState("");
  const remote = useRemote((o) => api.get(id, o), [id, version]);
  const c = remote.data;
  const writing = c?.generation_status === "generating";

  // While the problem is being written, look again every few seconds.
  useEffect(() => {
    if (!writing) return undefined;
    const timer = setTimeout(() => setVersion((v) => v + 1), POLL_MS);
    return () => clearTimeout(timer);
  }, [writing, version]);

  const start = async () => {
    setBusy("start");
    try {
      const sitting = await api.start(id);
      navigate(`/candidate/coding-attempts/${sitting.id}/solve`);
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
      toast({ type: "error", title: "Could not try again", message: e.code === "generation_in_progress" ? "Another challenge is still being written." : e.message });
    } finally {
      setBusy("");
    }
  };

  const all = <Link to="/candidate/coding" className="btn-secondary">All challenges</Link>;
  if (remote.status === "error" && !c) return <PageState kind="error" message={remote.error.status === 404 ? "This challenge was not found." : remote.error.message} onRetry={remote.reload} action={all} />;
  if (!c) return <PageState title="Loading the challenge" />;

  const ready = c.generation_status === "ready";
  const resuming = !!c.open_attempt_id;

  const facts = (
    <Card className="p-5">
      <FactList items={[
        ["Language", languageLabel(c.language)],
        ["Kind", kindLabel(c.kind)],
        ["Level", difficultyLabel(c.difficulty)],
        ["Time allowed", `${c.duration_minutes} min`],
        ["Tests", ready && c.tests_count],
        ["Best score", c.best_score != null && formatScore(c.best_score)],
        ["Attempts", c.attempts_count || "Not attempted yet"],
        ["Status", <StatusBadge key="s" status={c.status} />],
        ["Created", formatDate(c.created_at)],
      ]} />
    </Card>
  );
  const bar = ready && (
    <button type="button" onClick={start} disabled={busy === "start"} className="btn-primary btn-lg w-full">
      {busy === "start" && <Loader2 size={16} className="animate-spin" />} {resuming ? "Resume challenge" : c.attempts_count ? "Try again" : "Start challenge"}
    </button>
  );

  return (
    <div>
      <PageHeader title={challengeTitle(c)} subtitle={c.topic || undefined} actions={all} />
      <SideLayout side={facts} bar={bar} first>
        {writing && <Notice busy title="Writing your problem and checking its tests…">This page updates by itself. Your time does not start until you press Start.</Notice>}
        {c.generation_status === "failed" && (
          <Notice tone="danger" title="The problem could not be written" action={<button type="button" onClick={retry} disabled={busy === "retry"} className="btn-primary">{busy === "retry" && <Loader2 size={16} className="animate-spin" />} Try again</button>}>
            {generationMessage(c.generation_error)}
          </Notice>
        )}

        {ready && (
          <Card className="p-5 sm:p-6">
            <CardHeader title="Before you start" subtitle="Read this once. You can resume if you get disconnected." />
            <ul className="mt-4 max-w-[68ch] list-disc space-y-2 pl-5 text-[14px] leading-6 text-stone-700 marker:text-stone-400">
              <li>The countdown of <strong className="font-semibold text-ink">{c.duration_minutes} minutes</strong> starts when you press Start, and it runs on our server: closing the tab does not pause it.</li>
              <li>You get the problem, a few visible examples and an editor with syntax highlighting. Your code is saved as you type.</li>
              <li><strong className="font-semibold text-ink">Run tests</strong> as often as you like to see expected and actual output, compile errors and runtime errors. You can also run on your own input.</li>
              <li>When you submit, or when the time runs out, your code is graded on every test, including hidden ones you cannot see. The score is the share of tests passed.</li>
              <li>The report shows your code, which tests passed, how fast it ran and a review of your approach with ideas to improve it.</li>
            </ul>
          </Card>
        )}

        {c.attempts.length > 0 && (
          <section>
            <CardHeader title="Your attempts" subtitle="Newest first. Open one for the full report." className="mb-3" />
            <RowList>
              {c.attempts.map((t) => (
                <Row key={t.id} title={`Attempt ${t.number}`} to={`/candidate/coding-attempts/${t.id}/report`} action="Report"
                  meta={[
                    formatDate(t.submitted_at || t.started_at),
                    t.grading_status === "graded" && `${t.tests_passed} of ${t.tests_total} tests`,
                    formatTaken(t.time_taken_seconds),
                    `${t.runs_count} run${t.runs_count === 1 ? "" : "s"}`,
                    t.performance_rating && `speed: ${(RATING_LABEL[t.performance_rating] || t.performance_rating).toLowerCase()}`,
                  ].filter(Boolean).join(", ")}>
                  <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    {t.auto_submitted && <Badge tone="warning">Time ran out</Badge>}
                    {t.grading_status === "graded" ? <ScoreMark value={t.percentage} text={formatScore(t.percentage)} /> : <Badge tone="warning">{t.grading_status === "failed" ? "Grading failed" : "Grading"}</Badge>}
                  </span>
                </Row>
              ))}
            </RowList>
          </section>
        )}
      </SideLayout>
    </div>
  );
}
