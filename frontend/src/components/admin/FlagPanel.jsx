import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Badge, Card, FactList, FormField, Notice } from "@/components/app/primitives";
import { FlagStatusBadge } from "@/components/admin/platformParts";
import { platformAdminApi } from "@/api/platformAdminApi";
import { words } from "@/lib/interviewSessions";
import { NOTE_MAX, actionConsequence, flagActionLabel, flagSourceLabel, flagTargetLabel, noteError } from "@/lib/platformMap";
import { formatDate, relativeTime } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";

/**
 * One flag and the decision about it. The server takes only `dismiss` or `act` and works out what "act" means
 * from the target, so the button says the consequence in words. A missing target allows dismiss only.
 */
export default function FlagPanel({ flag, onDone }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const gone = flag.target === null;
  const decided = ["dismissed", "actioned"].includes(flag.status);

  const send = async (name, call, said, explain) => {
    setBusy(name);
    setError("");
    try {
      await call();
      toast(said);
      setNote("");
      onDone();
    } catch (problem) {
      setError(explain(problem));
    } finally {
      setBusy("");
    }
  };

  const review = () => send("review", () => platformAdminApi.review(flag.id), { title: "Marked as being reviewed", message: "You find it under Reviewing." }, (p) => (p.status === 409 ? "Another admin is already reviewing this flag." : p.message));
  const resolve = (action) => {
    const missing = noteError(note);
    if (missing) return setError(missing);
    const said = action === "act" ? { title: "Resolved and acted on", message: "The action was recorded against your account." } : { title: "Dismissed", message: "No action was taken." };
    return send(action, () => platformAdminApi.resolve(flag.id, { note: note.trim(), action }), said, (p) => p.field?.("note") || p.message);
  };

  return (
    <Card aria-label="The flag" className="p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[20px] font-semibold leading-7 text-ink [overflow-wrap:anywhere]">{flag.target?.label || flagTargetLabel(flag.targetType)}</h2>
          {flag.target?.label && <p className="text-[14px] leading-5 text-stone-500">{flagTargetLabel(flag.targetType)}</p>}
        </div>
        <FlagStatusBadge status={flag.status} />
      </div>

      <p className="my-5 whitespace-pre-line border-l-2 border-ink pl-4 text-[16px] leading-6 text-ink [overflow-wrap:anywhere]">{flag.reason}</p>
      <FactList
        items={[
          ["Came from", flagSourceLabel(flag.source)],
          ["By", flag.reportedBy],
          ["Raised", relativeTime(flag.createdAt)],
          ["What was done", flagActionLabel(flag.actionTaken)],
          ["Decided by", flag.resolvedBy && `${flag.resolvedBy}${flag.resolvedAt ? `, ${formatDate(flag.resolvedAt)}` : ""}`],
          ["Note", flag.resolutionNote],
        ]}
      />

      {decided ? (
        <p className="mt-5"><Badge tone="neutral">Nothing further to do</Badge></p>
      ) : (
        <div className="mt-6 space-y-4 border-t border-[var(--line)] pt-5">
          {gone && <Notice tone="warning">What this flag points at no longer exists, so it can only be dismissed.</Notice>}
          <FormField label="Resolution note" hint="Required. It is kept with the decision." htmlFor="flag-note" error={error}>
            <textarea id="flag-note" value={note} rows={3} maxLength={NOTE_MAX} onChange={(e) => { setNote(e.target.value); setError(""); }} className="field !h-auto py-2.5" placeholder="What you decided and why" />
          </FormField>
          <div className="flex flex-wrap gap-2">
            {!gone && <button type="button" disabled={Boolean(busy)} onClick={() => resolve("act")} className="btn-danger">{busy === "act" && <Loader2 size={16} className="animate-spin" />} {words(actionConsequence(flag.targetType))}</button>}
            <button type="button" disabled={Boolean(busy)} onClick={() => resolve("dismiss")} className="btn-secondary">Dismiss</button>
            {flag.status === "open" && <button type="button" disabled={Boolean(busy)} onClick={review} className="btn-ghost xl:ml-auto">Mark as reviewing</button>}
          </div>
        </div>
      )}
    </Card>
  );
}
