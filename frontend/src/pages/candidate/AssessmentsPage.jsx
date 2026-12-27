// Assessment history (Module 14): every assessment the candidate built, with its latest result, and how they are doing
// over time. Nothing is computed here: the scores, the trend and each skill's change come from the server.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { EmptyState, FilterPills, Notice, PageHeader, PageState, RowList, SearchField } from "@/components/app/primitives";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { StatusBadge } from "@/components/candidate/assessments/parts";
import { ProgressCard, SkillsCard } from "@/components/candidate/ProgressParts";
import TestRow from "@/components/candidate/TestRow";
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
  const filtered = status || q;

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

  const create = <Link to="/candidate/assessments/new" className="btn-primary"><Plus size={16} /> New assessment</Link>;
  const skills = (row) => `${row.job_role}: ${row.skills.slice(0, 4).join(", ")}${row.skills.length > 4 ? ` +${row.skills.length - 4}` : ""}`;

  return (
    <div className="space-y-6">
      <PageHeader title="Assessments" subtitle="Multiple-choice tests for any role and technology, against the clock." actions={create} />

      {p?.attempts > 0 && (
        <ProgressCard
          points={(p.scores_over_time || []).map((s) => ({ label: formatDate(s.date, { month: "short", day: "numeric" }), value: s.score, sub: s.title }))}
          facts={[["Taken", p.attempts], ["Best", p.best_score != null && formatScore(p.best_score)], ["Average", p.average_score != null && formatScore(p.average_score)], ["Trend", TREND_TEXT[p.trend]]]}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterPills label="Filter by status" options={FILTERS} value={status} onChange={setStatus} />
        <SearchField value={q} onChange={setQ} placeholder="Search by title or role" className="w-full sm:w-64" />
      </div>

      {list.status === "loading" && !list.data ? <PageState title="Loading your assessments" /> : list.data && rows.length === 0 ? (
        <EmptyState title={filtered ? "Nothing matches" : "No assessments yet"}
          message={filtered ? "Try another filter or search." : "Create your first one: pick a role, the skills to test and how hard it should be."}
          action={!filtered && create} />
      ) : rows.length > 0 && (
        <RowList aria-label="Assessments" aria-busy={list.refreshing}>
          {rows.map((row) => (
            <TestRow
              key={row.id}
              row={row}
              title={row.title}
              about={[skills(row), `${difficultyLabel(row.difficulty)}, ${row.question_count} questions, ${row.duration_minutes} min`]}
              to={`/candidate/assessments/${row.id}`}
              badge={<StatusBadge status={row.status} />}
              onDelete={() => setToDelete(row)}
              deleting={busy === row.id}
            />
          ))}
        </RowList>
      )}
      {list.status === "error" && <Notice tone="danger" onRetry={list.reload}>{list.error.message}</Notice>}

      <SkillsCard
        title="Your skills"
        subtitle="The average for each skill across all your tests, weakest first, and the change since the last test that covered it."
        rows={(p?.skills || []).slice(0, 8).map((s) => ({ key: s.skill, label: s.skill, value: s.average, text: formatScore(s.average), detail: `${s.attempts} test${s.attempts === 1 ? "" : "s"}`, change: s.change }))}
      />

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
