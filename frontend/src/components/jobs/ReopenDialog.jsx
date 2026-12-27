import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, FormField } from "@/components/app/primitives";
import { fromDateTimeInput } from "@/lib/jobMap";

/**
 * Asks for the new deadline of a closed job. The date-time is typed in the person's own time zone and sent as an instant.
 * `onConfirm(isoDeadline)`; `error` is the server's message about the deadline (1 hour to 6 months rules live on the server).
 */
export default function ReopenDialog({ title, busy, error, onConfirm, onClose }) {
  const [value, setValue] = useState("");
  const [local, setLocal] = useState("");

  const submit = (e) => {
    e.preventDefault();
    if (busy) return;
    const iso = fromDateTimeInput(value);
    if (!iso) return setLocal("Choose the new deadline");
    setLocal("");
    onConfirm(iso);
  };

  const message = local || error;
  return (
    <Dialog title={`Reopen ${title}?`} busy={busy} onClose={onClose} onSubmit={submit} actions={<button type="submit" disabled={busy} className="btn-primary">{busy && <Loader2 size={16} className="animate-spin" />} Reopen</button>}>
      <p className="mt-2 text-[14px] leading-6 text-stone-600">It keeps the same application link and accepts applications again until the new deadline (between 1 hour and about 6 months from now).</p>
      <div className="mt-5">
        <FormField label="New deadline" htmlFor="reopen-deadline" error={message}>
          <input id="reopen-deadline" type="datetime-local" value={value} onChange={(e) => { setValue(e.target.value); setLocal(""); }} aria-invalid={message ? "true" : undefined} className="field" autoFocus />
        </FormField>
      </div>
    </Dialog>
  );
}
