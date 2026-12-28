// Content monitor (Module 13, FR-74): every company's jobs and communities, read-only, with
// "flag for review" from a detail. A platform admin never edits a company's content here.
import { useState } from "react";
import { Badge, DataTable, EmptyState, FilterBar, Notice, PageHeader, PageState, Pager, Select, Tabs } from "@/components/app/primitives";
import { CommunityDrawer, JobDrawer } from "@/components/admin/ContentDrawers";
import { DateRange, NameCell, RefreshButton, RowCard } from "@/components/admin/platformParts";
import { platformAdminApi } from "@/api/platformAdminApi";
import { useDebounced } from "@/hooks/useDebounced";
import { useRemote } from "@/hooks/useRemote";
import { communityStatusLabel, communityStatusTone, joinModeShort } from "@/lib/communityMap";
import { JOB_STATUS } from "@/lib/jobMap";
import { formatDate } from "@/lib/candidateStats";

const PAGE_SIZE = 20;
const quiet = (value) => <span className="whitespace-nowrap text-stone-600">{value}</span>;
const JobStatus = ({ job }) => <Badge tone={JOB_STATUS[job.status]?.tone}>{JOB_STATUS[job.status]?.label || job.status}</Badge>;
const CommunityStatus = ({ community }) => <Badge tone={communityStatusTone(community.status)}>{communityStatusLabel(community.status)}</Badge>;

// What differs between the two lists: how to ask for them, what a row says and what it opens.
const KINDS = {
  jobs: {
    many: "jobs",
    search: "Search by title",
    statusName: "Job status",
    tone: (status) => JOB_STATUS[status]?.tone,
    statuses: [["", "Any status"], ["draft", "Draft"], ["open", "Open"], ["closed", "Closed"]],
    dates: true,
    load: ({ q, status, from, to, page }, o) => platformAdminApi.jobs({ q, status, createdFrom: from, createdTo: to, page, pageSize: PAGE_SIZE }, o),
    empty: ["No jobs match", "Change the filters, or no company has posted one yet."],
    name: (job) => job.title,
    sub: (job) => job.department || "No department",
    Status: ({ row }) => <JobStatus job={row} />,
    count: { label: "Applications", of: (job) => job.applications ?? 0 },
    Drawer: JobDrawer,
  },
  communities: {
    many: "communities",
    search: "Search by name",
    statusName: "Community status",
    tone: communityStatusTone,
    statuses: [["", "Any status"], ["active", "Active"], ["archived", "Archived"], ["removed", "Removed"]],
    load: ({ q, status, page }, o) => platformAdminApi.communities({ q, status, page, pageSize: PAGE_SIZE }, o),
    empty: ["No communities match", "Change the filters, or no company has created one yet."],
    name: (community) => community.name,
    sub: (community) => joinModeShort(community.join_mode),
    Status: ({ row }) => <CommunityStatus community={row} />,
    count: { label: "Members", of: (community) => community.member_count ?? 0 },
    Drawer: CommunityDrawer,
  },
};

export default function AdminCommunitiesLive() {
  const [tab, setTab] = useState("jobs");
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);
  return (
    <div>
      <PageHeader
        beside
        title="Jobs and communities"
        subtitle="Everything companies publish. You can read it here, and flag what needs a decision."
        actions={<RefreshButton label={`Refresh ${tab}`} onClick={refresh} />}
      />
      <Tabs value={tab} onChange={setTab} options={[{ value: "jobs", label: "Jobs" }, { value: "communities", label: "Communities" }]} />
      <Monitor key={tab} kind={KINDS[tab]} version={version} refresh={refresh} />
    </div>
  );
}

function Monitor({ kind, version, refresh }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const q = useDebounced(query);
  const list = useRemote((o) => kind.load({ q, status, from, to, page }, o), [q, status, from, to, page, version]);
  const reset = (setter) => (value) => { setter(value); setPage(1); };
  const rows = list.data?.results || [];
  const { name, sub, count, Status, Drawer } = kind;

  const columns = [
    { key: "name", label: "Name", cell: (row) => <NameCell name={name(row)} sub={sub(row)} onOpen={() => setOpen(row)} /> },
    { key: "company", label: "Company", cell: (row) => <span className="text-stone-600">{row.company?.name}</span> },
    { key: "count", label: count.label, className: "text-right tabular-nums", cell: (row) => quiet(count.of(row)) },
    { key: "created", label: "Created", className: "wide-only", cell: (row) => quiet(formatDate(row.created_at)) },
    { key: "status", label: "Status", cell: (row) => <Status row={row} /> },
  ];

  return (
    <div className="mt-4 space-y-4">
      <FilterBar value={query} onChange={reset(setQuery)} placeholder={kind.search}>
        <Select label={kind.statusName} value={status} onChange={reset(setStatus)} options={kind.statuses.map(([value, label]) => ({ value, label, tone: value ? kind.tone(value) : undefined }))} className="sm:w-40" />
        {kind.dates && <DateRange names={["Created from", "Created to"]} from={from} to={to} onFrom={reset(setFrom)} onTo={reset(setTo)} />}
      </FilterBar>

      {list.status === "error" && <Notice tone="danger" title={list.error.message} onRetry={list.reload} />}
      {list.data ? (
        <div className={`transition-opacity ${list.refreshing ? "opacity-60" : ""}`} aria-busy={list.refreshing}>
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(row) => row.id}
            onRowClick={setOpen}
            renderCard={(row) => <RowCard name={name(row)} sub={`${row.company?.name || ""}, ${count.of(row)} ${count.label.toLowerCase()}`} aside={<Status row={row} />} onOpen={() => setOpen(row)} />}
            empty={<EmptyState title={kind.empty[0]} message={kind.empty[1]} />}
          />
        </div>
      ) : list.status !== "error" && <PageState title={`Loading ${kind.many}`} />}
      {rows.length > 0 && <Pager page={page} onPage={setPage} hasNext={list.data.hasNext} total={`${list.data.count} ${kind.many}`} />}

      {open && <Drawer row={open} onClose={() => setOpen(null)} onFlagged={refresh} />}
    </div>
  );
}
