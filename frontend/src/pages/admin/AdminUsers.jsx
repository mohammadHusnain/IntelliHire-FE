import { useCallback, useMemo, useState } from "react";
import { Building2, Download, PauseCircle, PlayCircle, Trash2 } from "lucide-react";
import { ActionDialog, ActionMenu, DataTable, EmptyState, FilterBar, Notice, PageHeader, PageState, Pager, Select, Tabs } from "@/components/app/primitives";
import { Avatar } from "@/components/app/HeaderMenus";
import UserDrawer from "@/components/admin/UserDrawer";
import { StatusBadge } from "@/components/admin/companyParts";
import { NameCell, RowCard } from "@/components/admin/platformParts";
import { accountsApi } from "@/api/authApi";
import { usersApi } from "@/api/usersApi";
import { USE_MOCK_API } from "@/config/env";
import { ROUTES } from "@/config/routes";
import { useAdminAccounts } from "@/hooks/useAdminAccounts";
import { ACCOUNT_STATUS, practiceSummaryFor } from "@/lib/adminStats";
import { logAudit } from "@/store/auditStore";
import { formatDate } from "@/lib/candidateStats";
import { downloadFile, toCsv } from "@/lib/csv";
import { toast } from "@/store/toastStore";

const PAGE_SIZE = 50;
const ROLES = [{ value: "all", label: "All roles" }, { value: "candidate", label: "Candidates" }, { value: "company", label: "Companies" }];
const roleName = (a) => (a.role === "company" ? "Company" : "Candidate");
const SORTS = {
  newest: { label: "Newest first", fn: (a, b) => b.createdAt - a.createdAt },
  oldest: { label: "Oldest first", fn: (a, b) => a.createdAt - b.createdAt },
  name: { label: "Name, A to Z", fn: (a, b) => a.name.localeCompare(b.name) },
};

const ACTIONS = {
  // The real API takes no reason for a suspension, so none is asked for outside demo mode.
  suspend: { status: "suspended", title: (n) => `Suspend ${n}?`, message: "They are signed out immediately and cannot sign back in.", confirm: "Suspend account", reason: USE_MOCK_API, tone: "danger", audit: "suspend", toast: "suspended" },
  activate: { status: "active", title: (n) => `Reactivate ${n}?`, message: "They regain access to their workspace straight away.", confirm: "Reactivate", reason: false, audit: "activate", toast: "reactivated" },
  delete: { title: (n) => `Delete ${n}?`, message: "This permanently removes the account and cannot be undone. Their practice data stays on their own device.", confirm: "Delete account", reason: true, tone: "danger", audit: "delete", toast: "deleted" },
};

export default function AdminUsers() {
  const [version, setVersion] = useState(0);
  const [tab, setTab] = useState("all");
  const [role, setRole] = useState("all");
  const [sort, setSort] = useState("newest");
  const [query, setQuery] = useState("");
  const [wantedPage, setPage] = useState(1);
  const [selected, setSelected] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);

  const { accounts, status: loadStatus, error: loadError, truncated } = useAdminAccounts(version);

  const counts = useMemo(
    () => ({
      all: accounts.length,
      active: accounts.filter((a) => a.status === "active").length,
      pending: accounts.filter((a) => a.status === "pending").length,
      suspended: accounts.filter((a) => a.status === "suspended").length,
    }),
    [accounts],
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accounts
      .filter((a) => (tab === "all" || a.status === tab) && (role === "all" || a.role === role))
      .filter((a) => !q || `${a.name} ${a.email} ${a.companyName || ""}`.toLowerCase().includes(q))
      .sort(SORTS[sort].fn);
  }, [accounts, tab, role, query, sort]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(wantedPage, pages);
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const open = accounts.find((a) => a.id === openId);

  // Another list is on screen: start at its top, with nothing ticked that can't be seen.
  const goTo = (next) => { setPage(next); setSelected([]); };
  const reset = (setter) => (value) => { setter(value); goTo(1); };

  const run = useCallback(async (kind, targets, reason) => {
    const cfg = ACTIONS[kind];
    setBusy(true);
    const ok = [];
    const failed = [];
    for (const t of targets) {
      try {
        if (!USE_MOCK_API) await (kind === "suspend" ? usersApi.suspend(t.id) : usersApi.reactivate(t.id));
        else if (kind === "delete") await accountsApi.remove(t.id);
        else await accountsApi.setStatus(t.id, cfg.status, reason);
        logAudit({ action: cfg.audit, targetType: t.role, targetId: t.id, targetName: t.name, reason });
        ok.push(t);
      } catch (err) {
        failed.push({ name: t.name, message: err.message });
      }
    }
    if (ok.length) {
      toast({
        type: cfg.tone === "danger" ? "warning" : "success",
        title: ok.length === 1 ? `${ok[0].name} ${cfg.toast}` : `${ok.length} accounts ${cfg.toast}`,
        message: kind === "activate" ? "Access restored." : kind === "delete" ? "The account is gone for good." : "They can no longer sign in.",
      });
    }
    if (failed.length) toast({ type: "error", title: `${failed.length} could not be ${cfg.toast}`, message: failed[0].message });
    setVersion((v) => v + 1);
    setSelected([]);
    setDialog(null);
    setOpenId(null);
    setBusy(false);
  }, []);

  const exportCsv = () => {
    const headers = ["Name", "Email", "Role", "Status", "Registered", "Company", "Target role", "Interviews", "Average score"];
    const data = rows.map((a) => {
      const p = a.role === "candidate" ? practiceSummaryFor(a.id) : null;
      return [
        a.name, a.email, a.role, ACCOUNT_STATUS[a.status]?.label || a.status,
        new Date(a.createdAt).toISOString().slice(0, 10),
        a.companyName || "", p?.targetRole || a.desiredRole || "", p?.sessions ?? "", p?.avg ?? "",
      ];
    });
    const name = `intellihire-accounts-${new Date().toISOString().slice(0, 10)}.csv`;
    downloadFile(name, toCsv(headers, data));
    toast({ title: "Accounts exported", message: `${data.length} accounts saved to ${name}.` });
  };

  const askTo = (kind, targets) => setDialog({ kind, targets });
  const askSelected = (kind) => askTo(kind, shown.filter((a) => selected.includes(a.id)));
  const change = (a) => (a.status === "suspended" ? { kind: "activate", label: "Reactivate", icon: PlayCircle } : { kind: "suspend", label: "Suspend", icon: PauseCircle, danger: true });
  const menu = (a) => (
    <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
      <ActionMenu
        label={`More for ${a.name}`}
        items={[
          { ...change(a), onSelect: () => askTo(change(a).kind, [a]) },
          a.role === "company" && { label: "Manage in Companies", icon: Building2, to: ROUTES.ADMIN.COMPANIES },
          USE_MOCK_API && { label: "Delete", icon: Trash2, danger: true, onSelect: () => askTo("delete", [a]) },
        ]}
      />
    </div>
  );

  const columns = [
    { key: "name", label: "Name", cell: (a) => <NameCell name={a.name} sub={a.email} picture={<Avatar name={a.name} size={32} />} onOpen={() => setOpenId(a.id)} /> },
    { key: "role", label: "Role", cell: (a) => <span className="text-stone-600">{roleName(a)}</span> },
    { key: "detail", label: "Company or role wanted", className: "wide-only", cell: (a) => <span className="block max-w-[220px] truncate text-stone-600">{a.companyName || a.desiredRole || "—"}</span> },
    { key: "registered", label: "Registered", cell: (a) => <span className="whitespace-nowrap text-stone-600">{formatDate(a.createdAt)}</span> },
    { key: "status", label: "Status", cell: (a) => <StatusBadge status={a.status} /> },
    { key: "actions", label: <span className="sr-only">Actions</span>, className: "w-14", cell: menu },
  ];

  const card = (a) => (
    <RowCard name={a.name} sub={`${roleName(a)}, ${a.email}`} picture={<Avatar name={a.name} size={36} />} aside={a.status !== "active" && <StatusBadge status={a.status} />} menu={menu(a)} onOpen={() => setOpenId(a.id)} />
  );

  const cfg = dialog ? ACTIONS[dialog.kind] : null;
  const dialogName = dialog ? (dialog.targets.length === 1 ? dialog.targets[0].name : `${dialog.targets.length} accounts`) : "";
  const failed = loadStatus === "error";

  return (
    <div>
      <PageHeader
        title="Users"
        subtitle="Candidates and company accounts, and whether they can sign in."
        actions={<button type="button" onClick={exportCsv} disabled={!rows.length} className="btn-secondary"><Download size={16} /> Export CSV</button>}
      />

      <Tabs
        value={tab}
        onChange={reset(setTab)}
        options={[
          { value: "all", label: "All", count: counts.all },
          { value: "active", label: "Active", count: counts.active },
          { value: "pending", label: "Pending", count: counts.pending, alert: true },
          { value: "suspended", label: "Suspended", count: counts.suspended },
        ]}
      />
      <div className="my-4">
        <FilterBar value={query} onChange={reset(setQuery)} placeholder="Search name, email or company">
          <Select label="Role" value={role} onChange={reset(setRole)} options={ROLES} className="sm:w-44" />
          <Select sort label="Sort" value={sort} onChange={reset(setSort)} options={Object.entries(SORTS).map(([k, v]) => ({ value: k, label: v.label }))} className="sm:w-44" />
        </FilterBar>
      </div>

      {truncated && <Notice tone="warning" className="mb-4">Showing the first 1,000 accounts. The search looks only through these.</Notice>}
      {failed && <Notice tone="danger" className="mb-4" title={loadError || "Couldn't load the accounts."} onRetry={() => setVersion((v) => v + 1)} />}

      {selected.length > 0 && (
        <div className="mb-3 flex min-h-[56px] flex-wrap items-center gap-2 rounded-2xl bg-stone-200/70 px-4 py-2 text-[14px]">
          <p className="mr-2 font-medium text-ink">{selected.length} selected</p>
          <div className="order-1 grid w-full grid-cols-2 gap-2 sm:order-none sm:flex sm:w-auto">
            <button type="button" onClick={() => askSelected("suspend")} className="btn-secondary">Suspend</button>
            <button type="button" onClick={() => askSelected("activate")} className="btn-secondary">Reactivate</button>
          </div>
          <button type="button" onClick={() => setSelected([])} className="btn-ghost ml-auto hover:!bg-stone-200">Clear</button>
        </div>
      )}

      {loadStatus === "loading" ? (
        <PageState title="Loading accounts" />
      ) : (!failed || rows.length > 0) && (
        <DataTable
          columns={columns}
          rows={shown}
          rowKey={(a) => a.id}
          onRowClick={(a) => setOpenId(a.id)}
          selected={selected}
          selectLabel={(a) => `Select ${a.name}`}
          onToggle={(id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))}
          onToggleAll={(on) => setSelected(on ? shown.map((r) => r.id) : [])}
          renderCard={card}
          empty={
            <EmptyState
              title="No accounts match"
              message="Try a different search, tab or role."
              action={<button type="button" onClick={() => { setQuery(""); setTab("all"); setRole("all"); goTo(1); }} className="btn-secondary">Clear filters</button>}
            />
          }
        />
      )}
      <Pager className="mt-4" page={page} onPage={goTo} pages={pages} hasNext={page < pages} total={rows.length ? `${rows.length === counts.all ? "" : `${rows.length} of `}${counts.all} ${counts.all === 1 ? "account" : "accounts"}` : null} />

      {open && (
        <UserDrawer
          account={open}
          onClose={() => setOpenId(null)}
          actions={
            <div className="flex gap-2">
              <button type="button" onClick={() => askTo(change(open).kind, [open])} className="btn-secondary flex-1">{change(open).label}</button>
              {USE_MOCK_API && <button type="button" onClick={() => askTo("delete", [open])} className="btn-secondary flex-1 !text-red-700">Delete</button>}
            </div>
          }
        />
      )}

      {dialog && cfg && (
        <ActionDialog
          title={cfg.title(dialogName)}
          message={cfg.message}
          confirmLabel={cfg.confirm}
          tone={cfg.tone}
          requireReason={cfg.reason}
          busy={busy}
          onConfirm={(reason) => run(dialog.kind, dialog.targets, reason)}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
