import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Card, CardHeader } from "@/components/app/primitives";
import { applicationsApi } from "@/api/applicationsApi";
import { LIMITS } from "@/lib/applicationMap";
import { relativeTime } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";

/** What the team writes to each other about one candidate. `onAdded(note)` gets the saved note. */
export default function ApplicantNotes({ applicationId, notes, canAdd, onAdded }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const text = note.trim();
    if (!text) return setError("Write something first");
    setBusy(true);
    setError("");
    try {
      onAdded(await applicationsApi.addNote(applicationId, text));
      // Clear the box only if nothing new was typed while the note was being saved.
      setNote((current) => (current.trim() === text ? "" : current));
      toast({ title: "Note saved", message: "Your team can see it on this profile." });
    } catch (problem) {
      setError(problem.fieldErrors?.text?.[0] || problem.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-5">
      <CardHeader title="Team notes" subtitle="Only your team can see these" />
      {canAdd && (
        <form onSubmit={submit} noValidate className="mt-4">
          <label htmlFor="note-text" className="sr-only">Add a note</label>
          <textarea id="note-text" rows={3} maxLength={LIMITS.note} value={note} onChange={(e) => { setNote(e.target.value); setError(""); }} placeholder="Add a note for your team" aria-invalid={error ? "true" : undefined} className="field !h-auto resize-none py-3" />
          {error && <p role="alert" className="mt-2 text-[13px] text-red-700">{error}</p>}
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-[13px] tabular-nums text-stone-500">{note.length}/{LIMITS.note}</span>
            <button type="submit" disabled={busy} className="btn-secondary">{busy && <Loader2 size={16} className="animate-spin" />} Save note</button>
          </div>
        </form>
      )}
      {notes.length === 0 ? <p className="mt-4 text-[14px] text-stone-500">No notes yet.</p> : (
        <ul className="mt-4 divide-y divide-[var(--line)]">
          {notes.map((n) => (
            <li key={n.id} className="py-3 first:pt-0 last:pb-0">
              <p className="whitespace-pre-line text-[14px] leading-6 text-ink [overflow-wrap:anywhere]">{n.text}</p>
              <p className="mt-1 text-[13px] leading-5 text-stone-500">{n.author || "A former teammate"}, {relativeTime(n.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
