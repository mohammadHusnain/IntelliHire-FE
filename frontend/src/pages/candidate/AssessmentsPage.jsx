// Assessment history (Module 14): every assessment the candidate built, with its latest result, and how they are doing
// over time. Nothing is computed here: the scores, the trend and each skill's change come from the server.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Award, ClipboardCheck, Plus, Target, Trash2, TrendingUp } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, PageHeader, StatTile, TrendChart } from "@/components/app/primitives";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { Busy, Err, ScoreBadge, SkillBar, StatusBadge } from "@/components/candidate/assessments/parts";
import { assessmentsApi as api } from "@/api/assessmentsApi";
import { useRemote } from "@/hooks/useRemote";
import { difficultyLabel, formatScore } from "@/lib/assessments";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";

const FILTERS = [
  { value: "", label: "All" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
  { value: "not_started", label: "Not started" },
  { value: "failed", label: "Failed" },
];
const TREND_TEXT = { improving: "Improving", flat: "Steady", declining: "Declining" };

export default function AssessmentsPage() {
  const [version, setVersion] = useState(0);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState("");
  const list = useRemote((o) => api.list({ status, q }, o), [status, q, version]);
  const progress = useRemote((o) => api.progress(o), [version]);
  const rows = list.data?.results || [];
  const p = progress.data;

  const confirmRemove = async () => {
    const row = toDelete;
    if (!row) return;
    setBusy(row.id);
    try {
      await api.remove(row.id);
      setToDelete(null);
      toast({ title: "Assessment deleted" });
      setVersion((v) => v + 1);
    } catch (e) {
      toast({ type: "error", title: "Could not delete", message: e.message });
    } finally {
      setBusy("");
    }
  };

  const points = (p?.scores_over_time || []).map((s) => ({ label: formatDate(s.date, { month: "short", day: "numeric" }), value: s.score, sub: s.title }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Practice"
        title={<>Skill <em>assessments</em></>}
        subtitle="Build a multiple-choice test for any role and technology, sit it against the clock and see exactly where to improve."
        actions={<Link to="/candidate/assessments/new" className="btn-primary"><Plus size={15} /> New assessment</Link>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={ClipboardCheck} label="Tests taken" value={p?.attempts ?? "—"} />
        <StatTile icon={Target} label="Best score" value={p?.best_score != null ? formatScore(p.best_score) : "—"} />
        <StatTile icon={Award} label="Average" value={p?.average_score != null ? formatScore(p.average_score) : "—"} />
        <StatTile icon={TrendingUp} label="Trend" value={p?.trend ? TREND_TEXT[p.trend] : "—"} hint={p?.trend ? undefined : "Needs 4 finished tests"} />
      </div>

      {points.length > 1 && (
        <Card className="p-5">
          <CardHeader title="Score over time" subtitle="Each finished test, oldest to newest." />
          <div className="mt-3"><TrendChart points={points} /></div>
        </Card>
      )}

      {p?.skills?.length > 0 && (
        <Card className="p-5">
          <CardHeader title="Your skills" subtitle="Average result per skill across all your tests, weakest first. The arrow is the change since the last test that covered it." />
          <ul className="mt-2 divide-y divide-[var(--line)]">
            {p.skills.slice(0, 8).map((s) => (
              <SkillBar key={s.skill} skill={s.skill} detail={`${s.attempts} test${s.attempts === 1 ? "" : "s"}`} percentage={s.average} change={s.change} />
            ))}
          </ul>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
          {FILTERS.map((f) => (
            <button key={f.value} type="button" aria-pressed={status === f.value} onClick={() => setStatus(f.value)}
              className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold ${status === f.value ? "border-ink bg-ink text-white" : "border-[var(--line)] bg-white text-stone-600"}`}>
              {f.label}
            </button>
          ))}
        </div>
        <input aria-label="Search assessments" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title or role" className="field ml-auto !h-9 max-w-[260px] text-[13px]" />
      </div>

      {list.status === "loading" && !list.data ? <Busy label="Loading your assessments" /> : rows.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title={status || q ? "Nothing matches" : "No assessments yet"}
          message={status || q ? "Try another filter or search." : "Create your first one: pick a role, the skills to test and how hard it should be."}
          action={!status && !q ? <Link to="/candidate/assessments/new" className="btn-primary">New assessment</Link> : undefined} />
      ) : (
        <div className="space-y-2">
          {rows.map((row) => (
            <Card key={row.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold text-ink">{row.title}</p>
                <p className="mt-0.5 truncate text-[12px] text-stone-500">
                  {row.job_role} · {row.skills.slice(0, 4).join(", ")}{row.skills.length > 4 ? ` +${row.skills.length - 4}` : ""}
                </p>
                <p className="mt-0.5 text-[11.5px] text-stone-400">
                  {formatDate(row.created_at)} · {difficultyLabel(row.difficulty)} · {row.question_count} questions · {row.duration_minutes} min
                  {row.attempts_count > 0 ? ` · ${row.attempts_count} attempt${row.attempts_count === 1 ? "" : "s"}` : ""}
                </p>
              </div>
              <StatusBadge status={row.status} />
              {row.latest_score != null && <ScoreBadge value={row.latest_score} />}
              {row.best_score != null && row.attempts_count > 1 && <Badge tone="neutral">Best {formatScore(row.best_score)}</Badge>}
              <Link to={`/candidate/assessments/${row.id}`} className="btn-secondary !h-8 !px-3 text-[12px]">{row.status === "in_progress" ? "Resume" : "Open"}</Link>
              <button type="button" disabled={busy === row.id} onClick={() => setToDelete(row)} aria-label={`Delete ${row.title}`}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-red-600">
                <Trash2 size={14} />
              </button>
            </Card>
          ))}
        </div>
      )}
      {list.status === "error" && <Err message={list.error.message} onRetry={list.reload} />}

      <ConfirmDialog
        open={!!toDelete}
        title="Delete this assessment?"
        message="Its questions, every attempt and the reports are deleted for good. This cannot be undone and does not give back today's allowance."
        confirmLabel="Delete"
        danger
        busy={busy === toDelete?.id}
        onConfirm={confirmRemove}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
