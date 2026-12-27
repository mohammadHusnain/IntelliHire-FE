import { useState } from "react";
import { Badge, Card, CardHeader } from "@/components/app/primitives";
import { InlineError } from "@/components/admin/platformParts";
import { platformAdminApi } from "@/api/platformAdminApi";
import { alertSeverityLabel, alertSeverityTone, eventTypeLabel, mapAlert } from "@/lib/platformMap";
import { relativeTime } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";

/** Active system alerts (Module 5 raises them). Acknowledging only hides one until the condition returns. */
export default function ActiveAlerts({ remote, onChanged }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const rows = (remote.data?.results || remote.data || []).map(mapAlert);

  const acknowledge = async (alert) => {
    setBusy(alert.id);
    setError("");
    try {
      await platformAdminApi.acknowledgeAlert(alert.id);
      toast({ title: "Alert acknowledged", message: "It comes back if the condition returns." });
      onChanged();
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <Card aria-label="Active alerts" className="p-5 sm:p-6">
      <CardHeader title="Alerts" />
      {remote.status === "error" ? (
        <div className="mt-4"><InlineError message={remote.error.message} onRetry={remote.reload} /></div>
      ) : rows.length === 0 ? (
        <p className="mt-3 text-[14px] leading-6 text-stone-500">{remote.data ? "No alerts now." : "Loading…"}</p>
      ) : (
        <ul className="mt-2 divide-y divide-[var(--line)]">
          {rows.map((alert) => (
            <li key={alert.id} className="py-4 last:pb-0">
              <p className="flex flex-wrap items-center gap-2 text-[13px] text-stone-500">
                <Badge tone={alertSeverityTone(alert.severity)}>{alertSeverityLabel(alert.severity)}</Badge> {eventTypeLabel(alert.kind)}, {relativeTime(alert.createdAt)}
              </p>
              <p className="mt-2 text-[14px] leading-6 text-ink">{alert.message}</p>
              <button type="button" disabled={busy === alert.id} onClick={() => acknowledge(alert)} className="btn-secondary mt-3">Acknowledge</button>
            </li>
          ))}
        </ul>
      )}
      {error && <div className="mt-4"><InlineError message={error} /></div>}
    </Card>
  );
}
