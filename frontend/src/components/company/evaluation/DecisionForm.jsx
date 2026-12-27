import { useState } from "react";
import { Loader2 } from "lucide-react";
import { FormField } from "@/components/app/primitives";
import { evaluationApi } from "@/api/evaluationApi";
import { words } from "@/lib/interviewSessions";

/** The person's decision, with the reason for it. It is kept for good, so nothing is sent without a reason. */
export default function DecisionForm({ applicationId, onDecided }) {
  const [decision, setDecision] = useState("selected");
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await evaluationApi.decide(applicationId, { decision, note: note.trim(), notify });
      setNote("");
      setSaved(`Decision recorded. Application status is now ${words(result.status)}. This history is permanent.${result.hint?.filled ? " This role's listed openings are now filled." : ""}`);
      onDecided();
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <h3 className="text-[14px] font-semibold text-ink">Record a decision</h3>
      <FormField label="Outcome" htmlFor="decision-outcome">
        <select id="decision-outcome" value={decision} onChange={(e) => setDecision(e.target.value)} className="field cursor-pointer">
          <option value="selected">Select</option>
          <option value="rejected">Reject</option>
          <option value="on_hold">Hold</option>
        </select>
      </FormField>
      <FormField label="Rationale" htmlFor="decision-note">
        <textarea id="decision-note" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className="field !h-auto resize-y py-3" placeholder="The evidence behind the decision" />
      </FormField>
      <label className="flex items-start gap-3 text-[14px] leading-6 text-ink">
        <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-ink" /> Notify the candidate by email and account notification
      </label>
      {error && <p role="alert" className="text-[13px] text-red-700">{error}</p>}
      {saved && <p role="status" className="text-[13px] leading-5 text-emerald-800">{saved}</p>}
      <button type="submit" disabled={busy || !note.trim()} className="btn-primary">{busy && <Loader2 size={16} className="animate-spin" />} Record decision</button>
    </form>
  );
}
