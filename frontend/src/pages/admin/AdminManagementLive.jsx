// The activity log (Module 13, FR-76 / TC-46). Read-only by design: it can be filtered, read and
// exported, never written to. An entry can be flagged, which points a moderation flag at its target.
import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { DataTable, EmptyState, FactList, FilterBar, Notice, PageHeader, PageState, Pager } from "@/components/app/primitives";
import { DateRange, DetailDrawer, FlagForReview, NameCell, RefreshButton, RowCard, Section } from "@/components/admin/platformParts";
import { platformAdminApi } from "@/api/platformAdminApi";
import { useDebounced } from "@/hooks/useDebounced";
import { useRemote } from "@/hooks/useRemote";
import { eventTypeLabel, flagTargetLabel, mapActivityEvent } from "@/lib/platformMap";
import { words } from "@/lib/interviewSessions";
import { saveBlob } from "@/lib/download";
import { formatDate, relativeTime } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";

const PAGE_SIZE = 20;
const when = (time) => formatDate(time, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function AdminManagementLive() {
  const [eventType, setEventType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(null);
  const [exporting, setExporting] = useState(false);
  const typed = useDebounced(eventType);
  const filters = { eventType: typed.trim(), from, to };
  const list = useRemote((o) => platformAdminApi.activity({ ...filters, page, pageSize: PAGE_SIZE }, o), [JSON.stringify(filters), page, version]);
  const reset = (setter) => (value) => { setter(value); setPage(1); };
  const refresh = () => setVersion((v) => v + 1);
  const rows = (list.data?.results || []).map(mapActivityEvent);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const { blob, filename } = await platformAdminApi.exportActivity(filters);
      saveBlob(blob, filename || "activity.csv");
      toast({ title: "Activity exported", message: "The server caps the file at 5000 rows." });
    } catch (problem) {
      toast({ type: "error", title: "Export failed", message: problem.message });
    } finally {
      setExporting(false);
    }
  };

  const columns = [
    { key: "when", label: "Time", cell: (e) => <span className="whitespace-nowrap tabular-nums text-stone-600">{when(e.createdAt)}</span> },
    { key: "who", label: "Person", cell: (e) => <span className={e.actor ? "text-ink" : "text-stone-500"}>{e.actor?.name || "System"}</span> },
    { key: "what", label: "Action", cell: (e) => <NameCell name={eventTypeLabel(e.eventType)} sub={e.summary} onOpen={() => setOpen(e)} /> },
    { key: "target", label: "About", cell: (e) => <span className="text-stone-600">{e.targetType ? flagTargetLabel(e.targetType) : "—"}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Activity log"
        subtitle="Everything that happened, who did it and when. Nothing here can be edited or deleted."
        actions={
          <>
            <button type="button" onClick={exportCsv} disabled={exporting} className="btn-secondary">{exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Export CSV</button>
            <RefreshButton label="Refresh the log" onClick={refresh} />
          </>
        }
      />
      <div className="space-y-4">
        <FilterBar value={eventType} onChange={reset(setEventType)} placeholder="Event type, e.g. company.approved">
          <DateRange from={from} to={to} onFrom={reset(setFrom)} onTo={reset(setTo)} />
        </FilterBar>

        {list.status === "error" && <Notice tone="danger" title={list.error.message} onRetry={list.reload} />}
        {list.data ? (
          <div className={`transition-opacity ${list.refreshing ? "opacity-60" : ""}`} aria-busy={list.refreshing}>
            <DataTable
              columns={columns}
              rows={rows}
              rowKey={(e) => e.id}
              onRowClick={setOpen}
              renderCard={(e) => <RowCard name={eventTypeLabel(e.eventType)} sub={`${e.actor?.name || "System"}: ${e.summary}`} aside={relativeTime(e.createdAt)} onOpen={() => setOpen(e)} />}
              empty={<EmptyState title="No activity for these filters" message="Clear the filters or widen the dates." action={<button type="button" onClick={() => { setEventType(""); setFrom(""); setTo(""); setPage(1); }} className="btn-secondary">Clear filters</button>} />}
            />
          </div>
        ) : list.status !== "error" && <PageState title="Loading the log" />}
        {rows.length > 0 && <Pager page={page} onPage={setPage} hasNext={!!list.data.hasNext} total={`${list.data.count} ${list.data.count === 1 ? "entry" : "entries"}`} />}
      </div>

      {open && <EventDrawer event={open} onClose={() => setOpen(null)} onFlagged={refresh} />}
    </div>
  );
}

/** What was recorded beside the summary, in words. A list or an object is shown as it was stored. */
const recorded = (metadata) => Object.entries(metadata || {}).map(([key, value]) => [words(key), value === "" || value == null ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value)]);

function EventDrawer({ event: row, onClose, onFlagged }) {
  const detail = useRemote((o) => platformAdminApi.activityEvent(row.id, o), [row.id]);
  return (
    <DetailDrawer remote={detail} loading="Loading the entry" title={eventTypeLabel(row.eventType)} subtitle={when(row.createdAt)} onClose={onClose}>
      {(data) => {
        const event = mapActivityEvent(data);
        const extra = recorded(event.metadata);
        return (
          <>
            <p className="text-[16px] leading-6 text-ink [overflow-wrap:anywhere]">{event.summary}</p>
            <FactList
              items={[
                ["Person", event.actor?.name || "System"],
                ["Time", when(event.createdAt)],
                ["Event type", event.eventType],
                ["About", event.targetType && flagTargetLabel(event.targetType)],
                ["Its id", event.targetId],
              ]}
            />
            {extra.length > 0 && <Section title="Recorded with it"><FactList items={extra} /></Section>}
            <p className="text-[13px] leading-5 text-stone-500">The log is append-only: nothing here can be edited or deleted.</p>
            {event.targetType
              ? <FlagForReview send={(reason) => platformAdminApi.flagActivity(event.id, reason)} onFlagged={onFlagged} message="A flag now points at what this entry is about." explain={(p) => (p.code === "no_target" ? "This entry does not point at anything that can be flagged." : p.message)} />
              : <p className="text-[14px] text-stone-500">Nothing to flag: this entry points at no object.</p>}
          </>
        );
      }}
    </DetailDrawer>
  );
}
