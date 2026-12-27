import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, FormField } from "@/components/app/primitives";
import { evaluationApi } from "@/api/evaluationApi";
import { POLICIES, WEIGHTS, weightsSum } from "@/lib/evaluationMap";

/** How the three stages make the total of one role. Someone who may not change it can still read it. */
export default function WeightsDialog({ jobId, weights, canEdit, onSaved, onClose }) {
  const [draft, setDraft] = useState(weights);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const total = weightsSum(draft);
  const changed = [...WEIGHTS.map((w) => w.key), "missing_stage_policy"].some((key) => draft[key] !== weights[key]);
  const set = (key, value) => {
    setError("");
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const save = async (event) => {
    event.preventDefault();
    if (total !== 100) return setError("The three stage weights must add up to 100%.");
    setBusy(true);
    setError("");
    try {
      await evaluationApi.updateWeights(jobId, {
        ...Object.fromEntries(WEIGHTS.map((w) => [w.key, Number(draft[w.key])])),
        missing_stage_policy: draft.missing_stage_policy,
      });
      onSaved();
    } catch (problem) {
      setError(problem.fieldErrors?.weights?.[0] || problem.message);
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="How the total is made"
      busy={busy}
      onClose={onClose}
      onSubmit={save}
      actions={canEdit && <button type="submit" disabled={busy || total !== 100 || !changed} className="btn-primary">{busy && <Loader2 size={16} className="animate-spin" />} Save scoring policy</button>}
    >
      <div className="mt-5 space-y-5">
        <div className="grid grid-cols-3 gap-3">
          {WEIGHTS.map((w) => (
            <FormField key={w.key} label={w.label} htmlFor={w.key}>
              <span className="relative block">
                <input id={w.key} aria-label={`${w.label} weight`} type="number" min="0" max="100" value={draft[w.key]} disabled={!canEdit} onChange={(e) => set(w.key, e.target.value === "" ? "" : Number(e.target.value))} className="field !pr-8 tabular-nums" />
                <span aria-hidden className="absolute right-3 top-1/2 -translate-y-1/2 text-[14px] text-stone-500">%</span>
              </span>
            </FormField>
          ))}
        </div>
        <p className={`text-[13px] leading-5 ${total === 100 ? "text-stone-500" : "text-amber-800"}`}>Weights total {total}%. They must total exactly 100%.</p>
        <FormField label="When a score is missing" htmlFor="missing-policy">
          <select id="missing-policy" aria-label="Missing stage policy" value={draft.missing_stage_policy} disabled={!canEdit} onChange={(e) => set("missing_stage_policy", e.target.value)} className="field cursor-pointer">
            {POLICIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </FormField>
        {!canEdit && <p className="text-[13px] leading-5 text-stone-500">Only company admins and HR managers can change weights.</p>}
        {error && <p role="alert" className="text-[13px] text-red-700">{error}</p>}
      </div>
    </Dialog>
  );
}
