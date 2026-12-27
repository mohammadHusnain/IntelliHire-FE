import { useCallback, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { ActionDialog, DataTable, EmptyState, Notice, PageHeader, PageState, Pager, SearchField, Tabs } from "@/components/app/primitives";
import CompanyDrawer from "@/components/admin/CompanyDrawer";
import { CompanyActions, CompanyLogo, StatusBadge } from "@/components/admin/companyParts";
import { NameCell, RowCard } from "@/components/admin/platformParts";
import { platformCompaniesApi } from "@/api/platformCompaniesApi";
import { useDebounced } from "@/hooks/useDebounced";
import { useRemote } from "@/hooks/useRemote";
import { ACCOUNT_STATUS } from "@/lib/accountStatus";
import { formatDate, relativeTime } from "@/lib/candidateStats";
import { downloadFile, toCsv } from "@/lib/csv";
import { toast } from "@/store/toastStore";

const PAGE_SIZE = 20;
const TABS = [
  { value: "pending", label: "Waiting" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

// What each action sends and says. The server decides what is allowed; the reason rules mirror its (10+ characters).
const ACTIONS = {
  approve: { call: (id) => platformCompaniesApi.approve(id), title: (c) => `Approve ${c}?`, message: (c) => (c.status === "rejected" ? "This overturns the rejection. They will be able to sign in, post roles and review candidates, and we email them the good news." : "They will be able to sign in, post roles and review candidates."), confirm: "Approve company", reason: false, done: "approved", text: "They can now sign in and post roles." },
  reject: { call: (id, r) => platformCompaniesApi.reject(id, r), title: (c) => `Reject ${c}?`, message: "They will not be able to sign in. The reason is emailed to them so they can correct and re-submit.", confirm: "Reject company", reason: true, tone: "danger", done: "rejected", text: "They were told why." },
  suspend: { call: (id, r) => platformCompaniesApi.suspend(id, r), title: (c) => `Suspend ${c}?`, message: "Their team can no longer use the workspace until you reactivate it.", confirm: "Suspend company", reason: true, tone: "danger", done: "suspended", text: "Their workspace is blocked." },
  activate: { call: (id) => platformCompaniesApi.reactivate(id), title: (c) => `Reactivate ${c}?`, message: "They regain full access to their workspace.", confirm: "Reactivate", reason: false, done: "reactivated", text: "Access restored." },
};

const CONFLICT = {
  already_reviewed: "Another admin has already reviewed this company. The list was refreshed.",
  invalid_state: "This company is no longer in a state where that action applies. The list was refreshed.",
};

/** Real-backend company review: server-side tabs, search and pages; every decision is made by the server. */
export default function AdminCompaniesLive() {
  const [picked, setTab] = useState(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [openCompany, setOpenCompany] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const search = useDebounced(query);

  const counts = useRemote((o) => platformCompaniesApi.counts(o), []);
  // What waits comes first. With nothing waiting, the page opens on every company.
  const tab = picked ?? (counts.data?.pending === 0 ? "all" : "pending");
  const list = useRemote((o) => platformCompaniesApi.list({ status: tab, search, page, pageSize: PAGE_SIZE }, o), [tab, search, page]);
  const c = counts.data || { pending: 0, active: 0, suspended: 0, rejected: 0, all: 0 };
  const rows = list.data?.results || [];
  const pages = Math.max(1, Math.ceil((list.data?.count || 0) / PAGE_SIZE));

  const changeTab = (value) => {
    setTab(value);
    setPage(1);
  };
  const changeQuery = (value) => {
    setTab(tab);
    setQuery(value);
    setPage(1);
  };

  const refresh = useCallback(() => {
    counts.reload();
    list.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counts.reload, list.reload]);

  const run = async (kind, company, reason) => {
    const cfg = ACTIONS[kind];
    setTab(tab); // the list stays where it is after the last decision
    setBusy(true);
    try {
      await cfg.call(company.id, reason);
      toast({ type: cfg.tone === "danger" ? "warning" : "success", title: `${company.companyName} ${cfg.done}`, message: cfg.text });
      setDialog(null);
      setOpenCompany(null);
      refresh();
    } catch (error) {
      if (error.status === 409) {
        toast({ type: "warning", title: "Nothing changed", message: CONFLICT[error.code] || error.message });
        setDialog(null);
        setOpenCompany(null);
        refresh();
      } else {
        // 400 (reason) stays in the dialog's toast so the admin can fix the text and try again.
        toast({ type: "error", title: "Action failed", message: error.fieldErrors?.reason?.[0] || error.message });
      }
    } finally {
      setBusy(false);
    }
  };

  // Every company in the current tab and search (not only the page on screen), straight from the server.
  const exportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { results, truncated } = await platformCompaniesApi.listAll({ status: tab, search });
      const headers = ["Company", "Administrator", "Administrator email", "Official email", "Phone", "Industry", "Status", "Registered"];
      const data = results.map((co) => [
        co.companyName,
        co.name,
        co.adminEmail,
        co.email,
        co.phone,
        co.industry,
        ACCOUNT_STATUS[co.status]?.label || co.status,
        co.createdAt ? new Date(co.createdAt).toISOString().slice(0, 10) : "",
      ]);
      const name = `intellihire-companies-${tab}-${new Date().toISOString().slice(0, 10)}.csv`;
      downloadFile(name, toCsv(headers, data));
      toast(truncated
        ? { type: "warning", title: "Export is partial", message: `Only the first ${data.length.toLocaleString()} companies were saved to ${name}. Narrow the search to export the rest.` }
        : { title: "Companies exported", message: `${data.length} ${data.length === 1 ? "company" : "companies"} saved to ${name}.` });
    } catch (error) {
      toast({ type: "error", title: "Couldn't export", message: error.message });
    } finally {
      setExporting(false);
    }
  };

  const actions = (co, size) => <CompanyActions c={co} {...size} setDialog={setDialog} rejectedAction="approve" disabled={busy} />;

  const columns = [
    { key: "company", label: "Company", cell: (co) => <NameCell name={co.companyName} sub={co.email} picture={<CompanyLogo company={co} size={32} />} onOpen={() => setOpenCompany(co)} /> },
    { key: "industry", label: "Industry", className: "wide-only", cell: (co) => <span className="text-stone-600">{co.industry || "—"}</span> },
    { key: "admin", label: "Administrator", className: "wide-only", cell: (co) => <span className="text-stone-600">{co.name || "—"}</span> },
    { key: "registered", label: "Registered", cell: (co) => <span className="whitespace-nowrap text-stone-600">{formatDate(co.createdAt)}</span> },
    { key: "status", label: "Status", cell: (co) => <StatusBadge status={co.status} /> },
    { key: "actions", label: <span className="sr-only">Actions</span>, className: "text-right", cell: (co) => actions(co) },
  ];

  const card = (co) => (
    <RowCard name={co.companyName} sub={`${co.industry || "Industry not set"}, registered ${relativeTime(co.createdAt)}`} picture={<CompanyLogo company={co} />} aside={tab === "all" && <StatusBadge status={co.status} />} onOpen={() => setOpenCompany(co)}>
      {actions(co, { card: true })}
    </RowCard>
  );

  const cfg = dialog ? ACTIONS[dialog.kind] : null;
  const allReviewed = tab === "pending" && !search;
  // Before the counts arrive, an empty "Waiting" may still turn into "All".
  const loading = !list.data || (!picked && !rows.length && (counts.status === "loading" || list.refreshing));
  // A page that no longer exists (the list shrank) is answered with 404: offer the first page.
  const gone = list.error?.status === 404 && page > 1;

  return (
    <div>
      <PageHeader
        title="Companies"
        subtitle={c.pending ? `${c.pending} ${c.pending === 1 ? "company is" : "companies are"} waiting for a decision.` : "Every employer account on the platform."}
        actions={
          <button type="button" onClick={exportCsv} disabled={exporting} className="btn-secondary">
            {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Export CSV
          </button>
        }
      />

      <Tabs value={tab} onChange={changeTab} options={TABS.map((t) => ({ ...t, count: counts.data ? c[t.value] : undefined, alert: t.value === "pending" }))} />
      <SearchField value={query} onChange={changeQuery} placeholder="Search company name or email" className="my-4 sm:max-w-md" />

      {list.status === "error" && (gone
        ? <Notice tone="danger" className="mb-4" title="That page no longer exists." action={<button type="button" onClick={() => setPage(1)} className="btn-secondary">Go to page 1</button>} />
        : <Notice tone="danger" className="mb-4" title={list.error.message} onRetry={refresh} />)}

      {!loading ? (
        <div className={`transition-opacity ${list.refreshing ? "opacity-60" : ""}`} aria-busy={list.refreshing}>
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(co) => co.id}
            onRowClick={setOpenCompany}
            renderCard={card}
            empty={
              <EmptyState
                title={allReviewed ? "No companies waiting" : "No companies match"}
                message={allReviewed ? "Every employer account has been reviewed." : "Try a different search or tab."}
                action={query ? <button type="button" onClick={() => changeQuery("")} className="btn-secondary">Clear search</button> : allReviewed && <button type="button" onClick={() => changeTab("all")} className="btn-secondary">See all companies</button>}
              />
            }
          />
        </div>
      ) : list.status !== "error" && <PageState title="Loading companies" />}

      <Pager className="mt-4" page={page} onPage={setPage} pages={pages} hasNext={!!list.data?.hasNext} total={list.data?.count ? `${list.data.count} ${list.data.count === 1 ? "company" : "companies"}` : null} />

      {openCompany && <CompanyDrawer company={openCompany} actions={actions(openCompany, { full: true })} onClose={() => setOpenCompany(null)} />}

      {dialog && cfg && (
        <ActionDialog
          title={cfg.title(dialog.company.companyName)}
          message={typeof cfg.message === "function" ? cfg.message(dialog.company) : cfg.message}
          confirmLabel={cfg.confirm}
          tone={cfg.tone}
          requireReason={cfg.reason}
          busy={busy}
          onConfirm={(reason) => run(dialog.kind, dialog.company, reason)}
          onClose={() => !busy && setDialog(null)}
        />
      )}
    </div>
  );
}
