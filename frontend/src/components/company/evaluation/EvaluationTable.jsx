import { Badge, DataTable } from "@/components/app/primitives";
import { scoreText } from "@/lib/cvMap";
import { COMPARE_MAX, reportTone } from "@/lib/evaluationMap";
import { words } from "@/lib/interviewSessions";

const STAGES = [["cv_score", "CV"], ["screening_score", "Screening"], ["technical_score", "Technical"]];

const Stage = ({ value }) => (value == null ? <span className="text-stone-500">Missing</span> : <span className="tabular-nums text-ink">{scoreText(value)}</span>);

const Total = ({ row }) => (
  <span className="whitespace-nowrap">
    <span className="text-[16px] font-semibold tabular-nums text-ink">{scoreText(row.composite_score)}</span>
    {row.is_partial && <span className="ml-2 text-[13px] text-amber-800">{row.missing_stages.length} missing</span>}
  </span>
);

/** The candidates of one role by their total, with the score of every stage beside it. */
export default function EvaluationTable({ rows, selected, onToggle, onOpen, empty }) {
  const nameButton = (row) => <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(row); }} className="max-w-full truncate text-left font-medium leading-5 text-ink hover:underline">{row.full_name}</button>;
  return (
    <DataTable
      columns={[
        { key: "rank", label: "Rank", className: "w-16 tabular-nums text-stone-500", cell: (row) => row.rank },
        {
          key: "name", label: "Candidate", className: "max-w-[260px]", cell: (row) => (
            <>
              {nameButton(row)}
              <span className="block truncate text-[13px] leading-5 text-stone-500">{row.email}</span>
            </>
          ),
        },
        ...STAGES.map(([key, label]) => ({ key, label, className: "text-right", cell: (row) => <Stage value={row[key]} /> })),
        { key: "total", label: "Total", className: "text-right", cell: (row) => <Total row={row} /> },
        { key: "report", label: "Report", className: "wide-only", cell: (row) => <Badge tone={reportTone(row.report_status)}>{words(row.report_status || "none")}</Badge> },
        { key: "decision", label: "Decision", className: "text-stone-600", cell: (row) => (row.decision ? words(row.decision) : "No decision") },
      ]}
      rows={rows}
      rowKey={(row) => row.application_id}
      onRowClick={onOpen}
      selected={selected}
      onToggle={onToggle}
      selectLabel={(row) => `Compare ${row.full_name}`}
      max={COMPARE_MAX}
      empty={empty}
      renderCard={(row) => (
        <div className="surface p-4">
          <div className="flex items-start justify-between gap-3 text-[14px]">
            <div className="min-w-0">
              {nameButton(row)}
              <p className="text-[13px] leading-5 text-stone-500">Rank {row.rank}, {row.decision ? words(row.decision).toLowerCase() : "no decision"}</p>
            </div>
            <Total row={row} />
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-[13px]">
            {STAGES.map(([key, label]) => <div key={key}><dt className="text-stone-500">{label}</dt><dd className="mt-0.5 text-[14px]"><Stage value={row[key]} /></dd></div>)}
          </dl>
          <label className="mt-3 flex min-h-[44px] items-center gap-3 border-t border-[var(--line)] pt-3 text-[14px] text-ink">
            <input type="checkbox" checked={selected.includes(row.application_id)} disabled={!selected.includes(row.application_id) && selected.length >= COMPARE_MAX} onChange={() => onToggle(row.application_id)} className="h-4 w-4 accent-ink" /> Compare
          </label>
        </div>
      )}
    />
  );
}
