import { useState } from "react";
import { ActionDialog, PageHeader, PageState } from "@/components/app/primitives";
import ActiveAlerts from "@/components/admin/overview/ActiveAlerts";
import { HealthButton, HealthDrawer, HealthProblems } from "@/components/admin/overview/SystemHealth";
import { MainNumbers, Totals } from "@/components/admin/overview/Totals";
import WaitingForYou from "@/components/admin/overview/WaitingForYou";
import { InlineError } from "@/components/admin/platformParts";
import { platformAdminApi } from "@/api/platformAdminApi";
import { platformCompaniesApi } from "@/api/platformCompaniesApi";
import { usersApi } from "@/api/usersApi";
import { useRemote } from "@/hooks/useRemote";
import { toast } from "@/store/toastStore";

/** Totals the platform can report today, straight from the server. */
async function loadOverview({ signal }) {
  const [companies, pending, candidates, accounts] = await Promise.all([
    platformCompaniesApi.counts({ signal }),
    platformCompaniesApi.list({ status: "pending", page: 1, pageSize: 4 }, { signal }),
    usersApi.list({ role: "candidate", page_size: 1 }, { signal }),
    usersApi.list({ role: ["candidate", "company_admin", "hr"], page_size: 1 }, { signal }),
  ]);
  return {
    companies,
    pending: pending.results,
    candidates: candidates.count,
    accounts: accounts.count,
    suspended: accounts.status_counts?.suspended ?? 0,
  };
}

/**
 * The platform at a glance: what waits for a decision and the active alerts first, then the numbers
 * of `GET /platform-admin/dashboard/`. System health is one button until something fails.
 */
export default function AdminDashboardLive() {
  const [version, setVersion] = useState(0);
  const { status, data, error, reload } = useRemote((o) => loadOverview(o), [version]);
  const metrics = useRemote((o) => platformAdminApi.dashboard(o), [version]);
  const health = useRemote((o) => platformAdminApi.health(o), [version]);
  const alerts = useRemote((o) => platformAdminApi.alerts({ active: true }, o), [version]);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);

  const decide = async (company, approve, reason) => {
    setBusy(true);
    try {
      if (approve) await platformCompaniesApi.approve(company.id);
      else await platformCompaniesApi.reject(company.id, reason);
      toast({ type: approve ? "success" : "warning", title: `${company.companyName} ${approve ? "approved" : "rejected"}`, message: approve ? "They can now sign in and post roles." : "They were told why." });
      setDialog(null);
      setVersion((v) => v + 1);
    } catch (err) {
      if (err.status === 409) {
        toast({ type: "warning", title: "Nothing changed", message: "Another admin has already reviewed this company. The list was refreshed." });
        setDialog(null);
        setVersion((v) => v + 1);
      } else {
        toast({ type: "error", title: "Action failed", message: err.fieldErrors?.reason?.[0] || err.message });
      }
    } finally {
      setBusy(false);
    }
  };

  if (!data) return status === "error" ? <PageState kind="error" title="Couldn't load the overview" message={error?.message} onRetry={reload} /> : <PageState title="Loading the overview" />;

  const waiting = data.companies.pending;
  const m = metrics.data;
  const openHealth = () => setHealthOpen(true);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        subtitle={waiting ? `${waiting} ${waiting === 1 ? "company is" : "companies are"} waiting for approval.` : "No company approvals are outstanding right now."}
        actions={health.data && <HealthButton health={health.data} onOpen={openHealth} />}
      />
      {health.data ? <HealthProblems health={health.data} onOpen={openHealth} /> : health.status === "error" && <InlineError message={`System health: ${health.error.message}`} onRetry={health.reload} />}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7"><WaitingForYou companies={data.pending} total={waiting} flags={m ? m.moderation?.open_flags ?? 0 : null} busy={busy} onDecide={({ company, kind }) => setDialog({ company, approve: kind === "approve" })} /></div>
        <div className="min-w-0 lg:col-span-5"><ActiveAlerts remote={alerts} onChanged={() => setVersion((v) => v + 1)} /></div>
      </div>

      <MainNumbers metrics={m} accounts={data.accounts} companies={data.companies} />
      {metrics.status === "error" && <InlineError message={metrics.error.message} onRetry={metrics.reload} />}
      {m && <Totals metrics={m} />}

      {healthOpen && health.data && <HealthDrawer health={health.data} onClose={() => setHealthOpen(false)} />}
      {dialog && (
        <ActionDialog
          title={`${dialog.approve ? "Approve" : "Reject"} ${dialog.company.companyName}?`}
          message={dialog.approve ? "They will be able to sign in, post roles and review candidates." : "They will not be able to sign in. The reason is emailed to them so they can correct and re-submit."}
          confirmLabel={dialog.approve ? "Approve company" : "Reject company"}
          tone={dialog.approve ? "primary" : "danger"}
          requireReason={!dialog.approve}
          busy={busy}
          onConfirm={(reason) => decide(dialog.company, dialog.approve, reason)}
          onClose={() => !busy && setDialog(null)}
        />
      )}
    </div>
  );
}
