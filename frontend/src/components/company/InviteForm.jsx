import { useState } from "react";
import { Loader2 } from "lucide-react";
import { FormField } from "@/components/app/primitives";

/**
 * The link to one interview: how long it works and, when a rule is passed over, the reason.
 *   warning      why this one needs a reason: the reason is then always asked
 *   option       the words of the box that asks for a reason, for whoever may pass over the rule
 * `onSend` gets what the server takes: { expires_in_days, override, note }.
 */
export default function InviteForm({ id, warning = "", option = "", reasonLabel = "Reason", busy, error, onSend, onCancel }) {
  const [days, setDays] = useState(7);
  const [chosen, setChosen] = useState(false);
  const [note, setNote] = useState("");
  const [local, setLocal] = useState("");
  const override = Boolean(warning) || chosen;

  const submit = (event) => {
    event.preventDefault();
    if (override && !note.trim()) return setLocal("Give a reason for inviting someone who is not shortlisted.");
    setLocal("");
    onSend({ expires_in_days: Number(days), override, ...(override ? { note: note.trim() } : {}) });
  };

  return (
    <form onSubmit={submit} noValidate className="mt-4 space-y-5 rounded-xl bg-stone-50 p-4 sm:p-5">
      {warning && <p className="text-[14px] leading-6 text-amber-800">{warning}</p>}
      <FormField label="Link valid for (days, 1 to 14)" htmlFor={`${id}-days`}>
        <input id={`${id}-days`} type="number" min="1" max="14" value={days} onChange={(e) => setDays(e.target.value)} className="field !w-24" />
      </FormField>
      {!warning && option && (
        <label className="flex min-h-[24px] items-center gap-3 text-[14px] text-ink">
          <input type="checkbox" checked={chosen} onChange={(e) => setChosen(e.target.checked)} className="h-4 w-4 accent-ink" /> {option}
        </label>
      )}
      {override && (
        <FormField label={reasonLabel} htmlFor={`${id}-reason`}>
          <textarea id={`${id}-reason`} value={note} rows={2} maxLength={500} onChange={(e) => { setNote(e.target.value); setLocal(""); }} className="field !h-auto py-3" />
        </FormField>
      )}
      {(local || error) && <p role="alert" className="text-[13px] text-red-700">{local || error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || (chosen && !note.trim())} className="btn-dark">{busy && <Loader2 size={16} className="animate-spin" />} Send invitation</button>
        <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
      </div>
    </form>
  );
}
