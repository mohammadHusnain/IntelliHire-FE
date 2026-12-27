import { Loader2 } from "lucide-react";
import { Badge, DataTable } from "@/components/app/primitives";
import { statusLabel, statusTone } from "@/lib/applicationMap";
import { formatDate } from "@/lib/candidateStats";
import { cvLabel, cvLabelTone, scoreText } from "@/lib/cvMap";
import { AnalysisStateBadge } from "../cvAnalysisParts";

/** An analysis in one of these states can be asked for again. */
const RETRYABLE = ["failed", "manual_review"];

const Score = ({ row }) => (row.score == null ? <span className="text-stone-500">—</span> : <span className="whitespace-nowrap text-[16px] font-semibold tabular-nums text-ink">{scoreText(row.score)}<span className="text-[13px] font-normal text-stone-500"> / 100</span></span>);

const Result = ({ row }) => (
  <span className="flex flex-wrap items-center gap-2">
    {row.cv_label ? <Badge tone={cvLabelTone(row.cv_label)}>{cvLabel(row.cv_label)}</Badge> : <AnalysisStateBadge status={row.analysis_status} />}
    {row.stale && <span className="text-[13px] text-amber-800">Out of date</span>}
  </span>
);

/** Every application of a role, best CV match first. A row opens the evidence; `onRetry(id)` reads a failed CV again. */
export default function RankingTable({ rows, onOpen, onRetry, retrying, empty }) {
  const actions = (row) => (
    <span className="flex items-center justify-end gap-2" onClick={(event) => event.stopPropagation()}>
      {onRetry && RETRYABLE.includes(row.analysis_status) && (
        <button type="button" onClick={() => onRetry(row.id)} disabled={retrying === row.id} aria-label={`Analyse ${row.full_name}'s CV again`} className="btn-ghost">{retrying === row.id && <Loader2 size={16} className="animate-spin" />} Retry</button>
      )}
      <button type="button" onClick={() => onOpen(row)} className="btn-ghost">Details</button>
    </span>
  );
  return (
    <DataTable
      columns={[
        { key: "rank", label: "Rank", className: "w-16 tabular-nums text-stone-500", cell: (row) => row.rank },
        {
          key: "name", label: "Candidate", className: "max-w-[260px]", cell: (row) => (
            <>
              <span className="block truncate font-medium leading-5 text-ink">{row.full_name}</span>
              <span className="block truncate text-[13px] leading-5 text-stone-500">{row.email}</span>
            </>
          ),
        },
        { key: "score", label: "Match", cell: (row) => <Score row={row} /> },
        { key: "result", label: "Screening", cell: (row) => <Result row={row} /> },
        { key: "status", label: "Stage", cell: (row) => <Badge tone={statusTone(row.status)}>{statusLabel(row.status)}</Badge> },
        { key: "applied", label: "Applied", className: "wide-only whitespace-nowrap text-stone-600", cell: (row) => (row.submitted_at ? formatDate(row.submitted_at) : "—") },
        { key: "actions", label: <span className="sr-only">Actions</span>, className: "text-right", cell: actions },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      onRowClick={onOpen}
      empty={empty}
      renderCard={(row) => (
        <div className="surface p-4">
          <div className="flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-medium leading-5 text-ink">{row.rank}. {row.full_name}</span>
              <span className="block truncate text-[13px] leading-5 text-stone-500">{statusLabel(row.status)}{row.submitted_at && `, applied ${formatDate(row.submitted_at)}`}</span>
            </span>
            <Score row={row} />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2"><Result row={row} />{actions(row)}</div>
        </div>
      )}
    />
  );
}
