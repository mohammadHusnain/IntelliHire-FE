import { useState } from "react";
import { Loader2 } from "lucide-react";
import { ActionDialog, Card, Notice } from "@/components/app/primitives";
import { cvAnalysisApi } from "@/api/cvAnalysisApi";
import { validThreshold } from "@/lib/cvMap";
import { toast } from "@/store/toastStore";

/** From which CV match someone is shortlisted. The effect is shown first, then it is applied, and only if asked. */
export default function ThresholdCard({ jobId, config, manager, onSaved, onApplied }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const value = draft ?? String(config?.shortlist_threshold ?? 70);
  const changed = config && Number(value) !== config.shortlist_threshold;
  const count = preview?.would_shortlist ?? 0;

  const change = (event) => {
    setDraft(event.target.value);
    setPreview(null);
    setError("");
  };
  /** Every button asks the server the same way: refuse a wrong number here, show its answer or its refusal. */
  const ask = async (call) => {
    if (!validThreshold(value)) return setError("Enter a whole-number threshold from 0 to 100.");
    setBusy(true);
    setError("");
    try {
      await call(Number(value));
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  };
  const save = () => ask(async (threshold) => {
    onSaved(await cvAnalysisApi.updateConfig(jobId, { shortlist_threshold: threshold }));
    toast({ title: "Threshold saved", message: `CV shortlist threshold is now ${threshold}%.` });
  });
  const look = () => ask(async (threshold) => {
    setPreview(null);
    setPreview(await cvAnalysisApi.previewThreshold(jobId, threshold));
  });
  const apply = () => ask(async (threshold) => {
    const result = await cvAnalysisApi.applyThreshold(jobId, threshold);
    setDraft(String(result.threshold));
    setPreview(null);
    onApplied();
    toast({ title: "Shortlist updated", message: `${result.shortlisted} ${result.shortlisted === 1 ? "candidate was" : "candidates were"} shortlisted.` });
  });

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-72">
          <label htmlFor="threshold" className="text-[14px] font-medium leading-5 text-ink">Shortlist threshold</label>
          <div className="mt-2 flex items-center gap-4">
            <input type="range" min="0" max="100" step="1" value={Number(value) || 0} onChange={change} disabled={!manager} aria-label="Shortlist threshold, slider" className="h-6 min-w-0 flex-1 cursor-pointer accent-ink disabled:cursor-not-allowed" />
            <span className="relative">
              <input id="threshold" type="number" min="0" max="100" step="1" value={value} onChange={change} disabled={!manager} className="field !w-20 !pr-8 text-right tabular-nums" />
              <span aria-hidden className="absolute right-3 top-1/2 -translate-y-1/2 text-[14px] text-stone-500">%</span>
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={look} disabled={!manager || busy} className="btn-secondary">Preview</button>
          <button type="button" onClick={save} disabled={!manager || !changed || busy} className="btn-secondary">{busy && <Loader2 size={16} className="animate-spin" />} Save threshold</button>
        </div>
      </div>
      {!manager && <p className="mt-3 text-[13px] leading-5 text-stone-500">Only company admins and HR managers can change or apply shortlist thresholds.</p>}
      {error && <p role="alert" className="mt-3 text-[13px] text-red-700">{error}</p>}
      {preview && (
        <Notice className="mt-4" action={<button type="button" disabled={!manager || count === 0 || busy} onClick={() => setConfirm(true)} className="btn-dark">Shortlist {count}</button>}>
          At {preview.threshold}%, {count} of {preview.scored} scored applications would be shortlisted. No changes have been made.
        </Notice>
      )}
      {confirm && (
        <ActionDialog
          title="Apply shortlist threshold?"
          message={`This will move ${count} scored application${count === 1 ? "" : "s"} at or above ${value}% to Shortlisted. Applications below the threshold will not be rejected or changed.`}
          confirmLabel={`Shortlist ${count}`}
          busy={busy}
          onConfirm={apply}
          onClose={() => !busy && setConfirm(false)}
        />
      )}
    </Card>
  );
}
