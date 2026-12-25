// One coding challenge (Module 15): waits while the AI writes and checks the problem, shows the rules, starts (or
// resumes) a sitting, and lists the finished attempts so the candidate can see whether they improved.
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, Clock, Code2, Loader2, Play, RefreshCw, Target } from "lucide-react";
import { Badge, Card, CardHeader, PageHeader, StatTile } from "@/components/app/primitives";
import { Busy, Err, ScoreBadge, StatusBadge } from "@/components/candidate/coding/parts";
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

  if (remote.status === "error" && !c) return <Err message={remote.error.status === 404 ? "This challenge was not found." : remote.error.message} onRetry={remote.reload} />;
  if (!c) return <Busy label="Loading the challenge" />;

  const ready = c.generation_status === "ready";
  const resuming = !!c.open_attempt_id;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={languageLabel(c.language)} title={challengeTitle(c)} subtitle={`${difficultyLabel(c.difficulty)} · ${kindLabel(c.kind)}${c.topic ? ` · ${c.topic}` : ""}`}
        actions={<><Link to="/candidate/coding" className="btn-secondary">All challenges</Link>{ready && (
          <button type="button" onClick={start} disabled={busy === "start"} className="btn-primary">
            {busy === "start" ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />} {resuming ? "Resume challenge" : c.attempts_count ? "Try again" : "Start challenge"}
          </button>
        )}</>} />

      {writing && (
        <Card className="flex items-center gap-4 p-6" role="status">
          <Loader2 size={22} className="animate-spin text-brand" />
          <div>
            <p className="text-[15px] font-semibold text-ink">Writing your problem and checking its tests…</p>
            <p className="mt-0.5 text-[13px] text-stone-500">This page updates by itself. Your time does not start until you press Start.</p>
          </div>
        </Card>
      )}

      {c.generation_status === "failed" && (
        <Card className="flex flex-wrap items-center gap-4 border-red-200 p-6">
          <AlertTriangle size={22} className="text-red-600" />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-ink">The problem could not be written</p>
            <p className="mt-0.5 text-[13px] text-stone-500">{generationMessage(c.generation_error)}</p>
          </div>
          <button type="button" onClick={retry} disabled={busy === "retry"} className="btn-primary">
            {busy === "retry" ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Try again
          </button>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={Code2} label="Language" value={languageLabel(c.language)} hint={ready ? `${c.tests_count} tests` : undefined} />
        <StatTile icon={Clock} label="Time allowed" value={`${c.duration_minutes}`} suffix=" min" />
        <StatTile icon={Target} label="Difficulty" value={difficultyLabel(c.difficulty)} />
        <StatTile icon={Target} label="Best score" value={c.best_score != null ? formatScore(c.best_score) : "—"} hint={c.attempts_count ? `${c.attempts_count} attempt${c.attempts_count === 1 ? "" : "s"}` : "Not attempted yet"} />
      </div>

      {ready && (
        <Card className="p-6">
          <CardHeader title="Before you start" subtitle="Read this once; you can resume if you get disconnected." />
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-stone-600">
            <li>The countdown of <strong>{c.duration_minutes} minutes</strong> starts when you press Start, and it runs on our server: closing the tab does not pause it.</li>
            <li>You get the problem, a few visible examples and an editor with syntax highlighting. Your code is saved as you type.</li>
            <li><strong>Run tests</strong> as often as you like to see expected and actual output, compile errors and runtime errors. You can also run on your own input.</li>
            <li>When you submit, or when the time runs out, your code is graded on every test, including hidden ones you cannot see. The score is the share of tests passed.</li>
            <li>The report shows your code, which tests passed, how fast it ran and a review of your approach with ideas to improve it.</li>
          </ul>
        </Card>
      )}

      {c.attempts.length > 0 && (
        <Card className="p-6">
          <CardHeader title="Your attempts" subtitle="Newest first. Open one for the full report." />
          <ul className="mt-3 divide-y divide-[var(--line)]">
            {c.attempts.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="w-20 text-[13px] font-semibold text-ink">Attempt {t.number}</span>
                <span className="min-w-0 flex-1 text-[12.5px] text-stone-500">
                  {formatDate(t.submitted_at || t.started_at)} · {t.grading_status === "graded" ? `${t.tests_passed}/${t.tests_total} tests` : "grading…"} · {formatTaken(t.time_taken_seconds)} · {t.runs_count} run{t.runs_count === 1 ? "" : "s"}
                </span>
                {t.auto_submitted && <Badge tone="warning">Time ran out</Badge>}
                {t.performance_rating && <Badge tone="neutral">{RATING_LABEL[t.performance_rating] || t.performance_rating}</Badge>}
                {t.grading_status === "graded" ? <ScoreBadge value={t.percentage} /> : <Badge tone="warning">{t.grading_status === "failed" ? "Grading failed" : "Grading"}</Badge>}
                <Link to={`/candidate/coding-attempts/${t.id}/report`} className="btn-secondary !h-8 !px-3 text-[12px]">Report</Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="flex items-center gap-2 text-[12px] text-stone-400"><StatusBadge status={c.status} /> Created {formatDate(c.created_at)}</p>
    </div>
  );
}
