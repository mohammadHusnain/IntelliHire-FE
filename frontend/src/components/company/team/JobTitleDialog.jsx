import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, FormField } from "@/components/app/primitives";

/** Change one member's job title. `onSave` gives back the server's refusal, or nothing when it is stored. */
export default function JobTitleDialog({ member, busy, onSave, onClose }) {
  const [value, setValue] = useState(member.jobTitle);
  const [error, setError] = useState("");

  const save = async (event) => {
    event.preventDefault();
    const next = value.trim();
    if (next === member.jobTitle) return onClose();
    return setError((await onSave(next)) || "");
  };

  return (
    <Dialog title="Edit job title" busy={busy} onClose={onClose} onSubmit={save} actions={<button type="submit" disabled={busy} className="btn-primary">{busy && <Loader2 size={16} className="animate-spin" />} Save job title</button>}>
      <div className="mt-5">
        <FormField label={`Job title of ${member.name}`} htmlFor="job-title" error={error}>
          <input id="job-title" autoFocus maxLength={100} value={value} aria-invalid={error ? "true" : undefined} onChange={(e) => { setValue(e.target.value); setError(""); }} className="field" />
        </FormField>
      </div>
    </Dialog>
  );
}
