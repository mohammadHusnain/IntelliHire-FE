// The moderation queue (Module 13, FR-76). Flags raised by reports, by an admin or by the system:
// the list on one side, the flag and its decision on the other. After a decision the next one opens.
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { EmptyState, Notice, PageHeader, PageState, Pager, Select, Tabs } from "@/components/app/primitives";
import FlagPanel from "@/components/admin/FlagPanel";
import { RefreshButton } from "@/components/admin/platformParts";
import { platformAdminApi } from "@/api/platformAdminApi";
import { useRemote } from "@/hooks/useRemote";
import { FLAG_STATUS_FILTERS, FLAG_TARGETS, flagStatusLabel, flagTargetLabel, mapFlag } from "@/lib/platformMap";
import { relativeTime } from "@/lib/candidateStats";

const PAGE_SIZE = 20;

export default function AdminModeration() {
  const [status, setStatus] = useState("open");
  const [targetType, setTargetType] = useState("");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [at, setAt] = useState(0); // the place in the list: when a decided flag leaves it, the next one is there
  const [reading, setReading] = useState(false); // on a phone: the flag instead of the list
  const queue = useRemote((o) => platformAdminApi.moderation({ status, targetType, page, pageSize: PAGE_SIZE }, o), [status, targetType, page, version]);

  const rows = (queue.data?.results || []).map(mapFlag);
  const index = Math.min(at, rows.length - 1);
  const flag = rows[index];
  const gone = queue.error?.status === 404 && page > 1;
  const refresh = () => setVersion((v) => v + 1);
  const goTo = (next) => { setPage(next); setAt(0); setReading(false); };
  const reset = (setter) => (value) => { setter(value); goTo(1); };

  return (
    <div>
      <PageHeader
        beside
        title="Moderation"
        subtitle="Reports and flags. What you decide is recorded with your name."
        actions={<RefreshButton label="Refresh the queue" onClick={refresh} />}
      />
      <Tabs value={status} onChange={reset(setStatus)} options={FLAG_STATUS_FILTERS.map((value) => ({ value, label: flagStatusLabel(value), count: value === status && !queue.refreshing ? queue.data?.count : undefined }))} />
      <Select label="Target type" value={targetType} onChange={reset(setTargetType)} options={[{ value: "", label: "About anything" }, ...FLAG_TARGETS]} className={`my-4 sm:w-60 ${reading && flag ? "hidden lg:block" : ""}`} />

      {queue.status === "error" && (gone
        ? <Notice tone="danger" className="mb-4" title="That page is empty now." action={<button type="button" onClick={() => goTo(1)} className="btn-secondary">Go to page 1</button>} />
        : <Notice tone="danger" className="mb-4" title={queue.error.message} onRetry={queue.reload} />)}

      {!queue.data ? (
        queue.status !== "error" && <PageState title="Loading the queue" />
      ) : !flag ? (
        <EmptyState title={status === "open" ? "Nothing to moderate" : "Nothing here"} message={status === "open" ? "No report or flag is waiting on a decision." : `No flag is ${flagStatusLabel(status).toLowerCase()}.`} />
      ) : (
        <div className={`grid items-start gap-6 transition-opacity grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] ${queue.refreshing ? "pointer-events-none opacity-60" : ""}`} aria-busy={queue.refreshing}>
          <div className={reading ? "hidden lg:block" : ""}>
            <ul aria-label="The queue" className="surface divide-y divide-[var(--line)] overflow-hidden">
              {rows.map((item, i) => (
                <li key={item.id}>
                  <button type="button" aria-current={i === index ? "true" : undefined} onClick={() => { setAt(i); setReading(true); }} className={`block w-full px-4 py-3 text-left transition-colors focus-visible:!outline-offset-[-2px] sm:px-5 ${i === index ? "lg:bg-stone-100" : "hover:bg-stone-50"}`}>
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-[14px] font-medium leading-5 text-ink">{item.target?.label || flagTargetLabel(item.targetType)}</span>
                      <span className="shrink-0 text-[13px] text-stone-500">{relativeTime(item.createdAt)}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-[13px] leading-5 text-stone-500">{flagTargetLabel(item.targetType)}: {item.reason}</span>
                  </button>
                </li>
              ))}
            </ul>
            <Pager className="mt-4" page={page} onPage={goTo} hasNext={!!queue.data.hasNext} total={`${queue.data.count} ${queue.data.count === 1 ? "flag" : "flags"}`} />
          </div>
          <div className={`lg:sticky lg:top-24 ${reading ? "" : "hidden lg:block"}`}>
            <button type="button" onClick={() => setReading(false)} className="btn-ghost -ml-3 mb-2 lg:!hidden"><ArrowLeft size={16} aria-hidden /> Back to the queue</button>
            <FlagPanel key={flag.id} flag={flag} onDone={() => { setAt(index); refresh(); }} />
          </div>
        </div>
      )}
    </div>
  );
}
