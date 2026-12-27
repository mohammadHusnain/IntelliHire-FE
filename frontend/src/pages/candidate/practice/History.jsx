import { useState } from "react";
import { Link } from "react-router-dom";
import { Trash2 } from "lucide-react";
import { ActionMenu, EmptyState, Notice, PageHeader, PageState, Row, RowList, ScoreMark } from "@/components/app/primitives";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { ProgressCard, SkillsCard } from "@/components/candidate/ProgressParts";
import { metricLabel } from "@/lib/interviewMetrics";
import { mockInterviewApi as api } from "@/api/mockInterviewApi";
import { useRemote } from "@/hooks/useRemote";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";
import { OPEN } from "./options";

const STATUS = { invited: "not started", evaluated: "" };

export default function History() {
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState("");
  const [toDelete, setToDelete] = useState(null);
  const list = useRemote((o) => api.list({}, o), [version]);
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
      toast({ title: "Session deleted" });
      setVersion((v) => v + 1);
    } catch (e) {
      toast({ type: "error", title: "Could not delete", message: e.message });
    } finally {
      setBusy("");
    }
  };

  const status = (row) => STATUS[row.status] ?? row.status.replaceAll("_", " ");
  const meta = (row) => [formatDate(row.date), `${row.answered_count} answer${row.answered_count === 1 ? "" : "s"}`, status(row)].filter(Boolean).join(", ");

  return (
    <div className="space-y-6">
      <PageHeader title="Reports" subtitle="Your practice interviews and how you are doing." actions={<Link to="/candidate/interview/setup" className="btn-primary">New practice</Link>} />

      {p && rows.length > 0 && (
        <ProgressCard
          points={(p.scores_over_time || []).map((x) => ({ label: formatDate(x.date, { day: "numeric", month: "short" }), value: x.score }))}
          facts={[["Scored", p.scored_sessions || null], ["Best", p.best_score], ["Latest", p.latest_score], ["Trend", p.trend ? <span className="capitalize">{p.trend}</span> : <span className="font-medium text-stone-500">Needs 4 scored sessions</span>]]}
        />
      )}
      <SkillsCard
        title="Each area"
        subtitle="Your average over the last 10 scored sessions, 0 to 10."
        rows={Object.entries(p?.metric_averages || {}).map(([key, v]) => ({ key, label: metricLabel(key), value: v, max: 10, text: v }))}
      />

      {list.status === "loading" && !list.data ? <PageState title="Loading your sessions" /> : list.data && rows.length === 0 ? (
        <EmptyState title="No practice sessions yet" message="Start one to see it here." action={<Link to="/candidate/interview/setup" className="btn-primary">New practice</Link>} />
      ) : rows.length > 0 && (
        <RowList aria-label="Practice sessions">
          {rows.map((row) => {
            const open = OPEN.includes(row.status);
            return (
              <Row
                key={row.id}
                title={row.role_title || "General"}
                meta={meta(row)}
                to={open ? `/candidate/interview/room?s=${row.id}` : `/candidate/report/${row.id}`}
                action={open ? "Resume" : "Open"}
                menu={<ActionMenu label={`More for ${row.role_title || "General"}, ${formatDate(row.date)}`} items={[{ label: "Delete session", icon: Trash2, danger: true, disabled: busy === row.id, onSelect: () => setToDelete(row) }]} />}
              >
                {row.overall_score != null ? <ScoreMark value={row.overall_score} /> : !open && <span className="text-[13px] text-stone-500">{row.feedback_status === "failed" ? "Feedback failed" : "No score yet"}</span>}
              </Row>
            );
          })}
        </RowList>
      )}
      {list.status === "error" && <Notice tone="danger" onRetry={list.reload}>{list.error.message}</Notice>}

      <ConfirmDialog
        open={!!toDelete}
        title="Delete this practice session?"
        message="Its transcript and feedback are deleted for good. This cannot be undone."
        confirmLabel="Delete"
        danger
        busy={busy === toDelete?.id}
        onConfirm={confirmRemove}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
