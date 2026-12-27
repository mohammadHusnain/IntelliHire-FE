// Coding challenge history (Module 15): every challenge the candidate built, with its latest result, and how they are
// doing over time. Nothing is computed here: the scores, the trend and each language's results come from the server.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { EmptyState, FilterPills, Notice, PageHeader, PageState, RowList, SearchField, Select } from "@/components/app/primitives";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { StatusBadge } from "@/components/candidate/coding/parts";
import { ProgressCard, SkillsCard } from "@/components/candidate/ProgressParts";
import TestRow from "@/components/candidate/TestRow";
import { codingApi as api } from "@/api/codingApi";
import { useRemote } from "@/hooks/useRemote";
import { LANGUAGES, challengeTitle, difficultyLabel, formatScore, kindLabel, languageLabel } from "@/lib/coding";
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

export default function CodingPage() {
  const [version, setVersion] = useState(0);
  const [status, setStatus] = useState("");
  const [language, setLanguage] = useState("");
  const [q, setQ] = useState("");
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState("");
  const list = useRemote((o) => api.list({ status, language, q }, o), [status, language, q, version]);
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
      toast({ title: "Challenge deleted" });
      setVersion((v) => v + 1);
    } catch (e) {
      toast({ type: "error", title: "Could not delete", message: e.message });
    } finally {
      setBusy("");
    }
  };

  const filtered = status || language || q;
  const create = <Link to="/candidate/coding/new" className="btn-primary"><Plus size={16} /> New challenge</Link>;

  return (
    <div className="space-y-6">
      <PageHeader title="Coding" subtitle="Write and run real code in the browser, against the clock. Every submission is graded on hidden tests." actions={create} />

      {p?.attempts > 0 && (
        <ProgressCard
          points={(p.scores_over_time || []).map((s) => ({ label: formatDate(s.date, { month: "short", day: "numeric" }), value: s.score, sub: s.title }))}
          facts={[["Done", p.attempts], ["Best", p.best_score != null && formatScore(p.best_score)], ["Average", p.average_score != null && formatScore(p.average_score)], ["Trend", TREND_TEXT[p.trend]]]}
        />
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full min-w-0 lg:w-auto lg:flex-1"><FilterPills label="Filter by status" options={FILTERS} value={status} onChange={setStatus} /></div>
        <Select label="Filter by language" value={language} onChange={setLanguage} options={[{ value: "", label: "All languages" }, ...LANGUAGES]} className="w-full sm:w-44" />
        <SearchField value={q} onChange={setQ} placeholder="Search challenges" className="w-full sm:w-56" />
      </div>

      {list.status === "loading" && !list.data ? <PageState title="Loading your challenges" /> : list.data && rows.length === 0 ? (
        <EmptyState title={filtered ? "Nothing matches" : "No coding challenges yet"}
          message={filtered ? "Try another filter or search." : "Create your first one: pick a language and a level, and the AI writes a problem with tests."}
          action={!filtered && create} />
      ) : rows.length > 0 && (
        <RowList aria-label="Coding challenges" aria-busy={list.refreshing}>
          {rows.map((row) => (
            <TestRow
              key={row.id}
              row={row}
              title={challengeTitle(row)}
              about={[[languageLabel(row.language), kindLabel(row.kind).toLowerCase(), row.topic].filter(Boolean).join(", "), `${difficultyLabel(row.difficulty)}, ${row.duration_minutes} min`]}
              to={`/candidate/coding/${row.id}`}
              badge={<StatusBadge status={row.status} />}
              onDelete={() => setToDelete(row)}
              deleting={busy === row.id}
            />
          ))}
        </RowList>
      )}
      {list.status === "error" && <Notice tone="danger" onRetry={list.reload}>{list.error.message}</Notice>}

      <SkillsCard
        title="By language"
        subtitle="Your average in each language, most practised first."
        rows={(p?.languages || []).map((l) => ({ key: l.language, label: languageLabel(l.language), value: l.average, text: formatScore(l.average), detail: `${l.attempts} challenge${l.attempts === 1 ? "" : "s"}`, note: `Best ${formatScore(l.best)}, latest ${formatScore(l.latest)}` }))}
      />

      <ConfirmDialog
        open={!!toDelete}
        title="Delete this challenge?"
        message="The problem, every attempt and the reports are deleted for good. This cannot be undone and does not give back today's allowance."
        confirmLabel="Delete"
        danger
        busy={busy === toDelete?.id}
        onConfirm={confirmRemove}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
