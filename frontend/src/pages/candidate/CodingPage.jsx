// Coding challenge history (Module 15): every challenge the candidate built, with its latest result, and how they are
// doing over time. Nothing is computed here: the scores, the trend and each language's results come from the server.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Award, Code2, Plus, Target, Trash2, TrendingUp } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, PageHeader, StatTile, TrendChart } from "@/components/app/primitives";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { Busy, Err, ScoreBadge, StatusBadge } from "@/components/candidate/coding/parts";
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

  const points = (p?.scores_over_time || []).map((s) => ({ label: formatDate(s.date, { month: "short", day: "numeric" }), value: s.score, sub: s.title }));
  const filtered = status || language || q;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Practice"
        title={<>Coding <em>challenges</em></>}
        subtitle="Write, run and debug real code in the browser against the clock. Every submission is graded on hidden tests, then reviewed."
        actions={<Link to="/candidate/coding/new" className="btn-primary"><Plus size={15} /> New challenge</Link>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={Code2} label="Challenges done" value={p?.attempts ?? "—"} />
        <StatTile icon={Target} label="Best score" value={p?.best_score != null ? formatScore(p.best_score) : "—"} />
        <StatTile icon={Award} label="Average" value={p?.average_score != null ? formatScore(p.average_score) : "—"} />
        <StatTile icon={TrendingUp} label="Trend" value={p?.trend ? TREND_TEXT[p.trend] : "—"} hint={p?.trend ? undefined : "Needs 4 graded challenges"} />
      </div>

      {points.length > 1 && (
        <Card className="p-5">
          <CardHeader title="Score over time" subtitle="The share of tests passed in each graded challenge, oldest to newest." />
          <div className="mt-3"><TrendChart points={points} /></div>
        </Card>
      )}

      {p?.languages?.length > 0 && (
        <Card className="p-5">
          <CardHeader title="By language" subtitle="How you do in each language you have practised, most practised first." />
          <ul className="mt-2 divide-y divide-[var(--line)]">
            {p.languages.map((l) => (
              <li key={l.language} className="flex flex-wrap items-center gap-3 py-2.5 text-[13px]">
                <span className="w-28 font-semibold text-ink">{languageLabel(l.language)}</span>
                <span className="flex-1 text-stone-500">{l.attempts} challenge{l.attempts === 1 ? "" : "s"} · average {formatScore(l.average)} · best {formatScore(l.best)}</span>
                <ScoreBadge value={l.latest} />
              </li>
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
        <select aria-label="Filter by language" value={language} onChange={(e) => setLanguage(e.target.value)} className="field !h-9 w-auto text-[13px]">
          <option value="">All languages</option>
          {LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
        <input aria-label="Search challenges" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title or topic" className="field ml-auto !h-9 max-w-[260px] text-[13px]" />
      </div>

      {list.status === "loading" && !list.data ? <Busy label="Loading your challenges" /> : rows.length === 0 ? (
        <EmptyState icon={Code2} title={filtered ? "Nothing matches" : "No coding challenges yet"}
          message={filtered ? "Try another filter or search." : "Create your first one: pick a language and a level, and the AI writes a problem with tests."}
          action={!filtered ? <Link to="/candidate/coding/new" className="btn-primary">New challenge</Link> : undefined} />
      ) : (
        <div className="space-y-2">
          {rows.map((row) => (
            <Card key={row.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold text-ink">{challengeTitle(row)}</p>
                <p className="mt-0.5 truncate text-[12px] text-stone-500">
                  {languageLabel(row.language)} · {difficultyLabel(row.difficulty)} · {kindLabel(row.kind)}{row.topic ? ` · ${row.topic}` : ""}
                </p>
                <p className="mt-0.5 text-[11.5px] text-stone-400">
                  {formatDate(row.created_at)} · {row.duration_minutes} min
                  {row.attempts_count > 0 ? ` · ${row.attempts_count} attempt${row.attempts_count === 1 ? "" : "s"}` : ""}
                </p>
              </div>
              <StatusBadge status={row.status} />
              {row.latest_score != null && <ScoreBadge value={row.latest_score} />}
              {row.best_score != null && row.attempts_count > 1 && <Badge tone="neutral">Best {formatScore(row.best_score)}</Badge>}
              <Link to={`/candidate/coding/${row.id}`} className="btn-secondary !h-8 !px-3 text-[12px]">{row.status === "in_progress" ? "Resume" : "Open"}</Link>
              <button type="button" disabled={busy === row.id} onClick={() => setToDelete(row)} aria-label={`Delete ${challengeTitle(row)}`}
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
