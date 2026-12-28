import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, FormField, Select } from "@/components/app/primitives";
import { LIMITS, STATUS_OPTIONS, statusLabel } from "@/lib/applicationMap";
import { DECISION_STATUSES } from "@/api/applicationsApi";

/**
 * Change the status of one application (or of several: `count`). The current status is not offered (the server refuses
 * "the same status"). `onConfirm(status, note, { notify })`: `notify` is offered (and on by default) for a final decision,
 * so the candidate is emailed. `error` is the server's refusal, shown inside the dialog.
 */
export default function StatusDialog({ title, current = null, initial = "", count = 1, busy, error, onConfirm, onClose }) {
  const [status, setStatus] = useState(initial);
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const decision = DECISION_STATUSES.includes(status);
  const [local, setLocal] = useState("");
  const options = STATUS_OPTIONS.filter((s) => s.value !== current);

  const submit = (e) => {
    e.preventDefault();
    if (busy) return;
    if (!status) return setLocal("Choose the new status");
    setLocal("");
    onConfirm(status, note.trim(), { notify: decision && notify });
  };

  const message = local || error;
  return (
    <Dialog title={title} busy={busy} onClose={onClose} onSubmit={submit} actions={<button type="submit" disabled={busy} className="btn-primary">{busy && <Loader2 size={16} className="animate-spin" />} Update status</button>}>
      {current && <p className="mt-1 text-[14px] text-stone-600">Now: {statusLabel(current)}</p>}
      <div className="mt-5 space-y-5">
        <FormField label={count > 1 ? `New status for ${count} candidates` : "New status"} htmlFor="status-new">
          <Select id="status-new" value={status} onChange={(value) => { setStatus(value); setLocal(""); }} options={options} placeholder="Select a status" invalid={Boolean(message)} autoFocus />
        </FormField>
        <FormField label="Note (optional, kept in the history)" htmlFor="status-note" aside={`${note.length}/${LIMITS.statusNote}`}>
          <textarea id="status-note" rows={3} maxLength={LIMITS.statusNote} value={note} onChange={(e) => setNote(e.target.value)} className="field !h-auto resize-none py-3" />
        </FormField>
        {decision ? (
          <label className="flex items-start gap-3 text-[14px] leading-6 text-ink">
            <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-ink" />
            <span>Email the candidate about this decision <span className="block text-[13px] leading-5 text-stone-500">A short, neutral message. Your note is not included.</span></span>
          </label>
        ) : <p className="text-[13px] leading-5 text-stone-500">The candidate is not emailed about this change.</p>}
        {message && <p role="alert" className="text-[13px] text-red-700">{message}</p>}
      </div>
    </Dialog>
  );
}
