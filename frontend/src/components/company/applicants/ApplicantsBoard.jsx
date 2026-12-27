import { useState } from "react";
import { Link } from "react-router-dom";
import { applicationsApi } from "@/api/applicationsApi";
import { useRemote } from "@/hooks/useRemote";
import { APPLICATION_STATUSES, LIMITS } from "@/lib/applicationMap";
import { relativeTime } from "@/lib/candidateStats";
import { scoreText } from "@/lib/cvMap";

function BoardCard({ a, showJob }) {
  return (
    <Link to={`/company/candidates/${a.id}`} className="block rounded-xl border border-[var(--line)] bg-white p-3 transition-colors hover:border-[#A8A29E]">
      <span className="block truncate text-[14px] font-medium leading-5 text-ink">{a.name}</span>
      <span className="block truncate text-[13px] leading-5 text-stone-500">{showJob ? a.job?.title || "No role" : a.institution}</span>
      <span className="mt-2 flex flex-wrap items-baseline justify-between gap-x-2 text-[13px] leading-5 text-stone-500">
        <span className="whitespace-nowrap">{relativeTime(a.submittedAt)}</span>
        {a.cvScore != null && <span className="shrink-0 font-medium tabular-nums text-ink">{scoreText(a.cvScore)}% match</span>}
      </span>
    </Link>
  );
}

/** One column: the applications of one status (first 10, then "Show more"), under the same filters as the table. */
function BoardColumn({ status, filters, version }) {
  const [size, setSize] = useState(LIMITS.boardPage);
  const column = useRemote((o) => applicationsApi.list({ ...filters, status: status.value, pageSize: size }, o), [JSON.stringify(filters), status.value, size, version]);
  const items = column.data?.results || [];
  const total = column.data?.count ?? 0;
  const rest = total - items.length;
  return (
    <section className="min-w-0" aria-label={status.label}>
      <header className="mb-3 flex items-baseline justify-between gap-2 border-b border-[#D6D3D1] pb-2">
        <h2 className="truncate text-[13px] font-medium text-ink">{status.label}</h2>
        <span className="shrink-0 text-[13px] tabular-nums text-stone-500">{column.data ? total : ""}</span>
      </header>
      <div className="flex flex-col gap-2">
        {column.status === "error" && <p role="alert" className="text-[13px] leading-5 text-red-700">{column.error.message} <button type="button" onClick={column.reload} className="font-medium underline">Try again</button></p>}
        {items.map((a) => <BoardCard key={a.id} a={a} showJob={!filters.jobId} />)}
        {column.data && items.length === 0 && <p className="text-[13px] text-stone-500">Nobody here</p>}
        {rest > 0 && size < LIMITS.boardMax && (
          <button type="button" onClick={() => setSize((n) => Math.min(LIMITS.boardMax, n + LIMITS.boardPage * 2))} disabled={column.status === "loading"} className="btn-secondary !px-2">Show more ({rest})</button>
        )}
        {rest > 0 && size >= LIMITS.boardMax && <p className="text-[13px] leading-5 text-stone-500">{rest} more: use the table.</p>}
      </div>
    </section>
  );
}

/** The stages side by side. Offered from tablets up; if the window gets narrower the columns go under each other, never off the screen. */
export default function ApplicantsBoard({ filters, version }) {
  return (
    <div className="md:overflow-x-auto md:pb-2">
      <div className="grid gap-6 md:min-w-[1080px] md:grid-cols-7 md:gap-3">
        {APPLICATION_STATUSES.map((s) => <BoardColumn key={s.value} status={s} filters={filters} version={version} />)}
      </div>
    </div>
  );
}
