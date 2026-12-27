import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Drawer, Notice, SettingList, SettingRow } from "@/components/app/primitives";
import { cvAnalysisApi } from "@/api/cvAnalysisApi";
import { HIRING_MODES, WEIGHT_FIELDS, validAiWeight, weightValues, weightsError, weightsTotal } from "@/lib/cvMap";
import { toast } from "@/store/toastStore";
import { Loading } from "../cvAnalysisParts";

const FLAGS = [
  { key: "auto_analyse", title: "Analyse each CV on arrival", description: "Every new application is read and scored without anyone asking." },
  { key: "auto_shortlist", title: "Shortlist at or above the threshold", description: "Anyone who reaches the threshold is shortlisted automatically. Nobody is ever rejected automatically." },
  // Sends a real screening invitation (a 3-minute AI voice call) to everyone shortlisted for this role, by hand, by rule or by threshold.
  { key: "invite_on_shortlist", title: "Invite to a screening interview on shortlisting", description: "Everyone shortlisted for this role is emailed a link to the 3-minute AI screening call straight away. Turn it off to invite by hand." },
];
const AI_SHARE = { key: "weight_ai_review", label: "AI review share", hint: "The final score blends the four parts above with an AI review of the whole CV against the whole job. 0 turns the AI review off." };

function Weight({ field, name, value, shown, manager, onChange }) {
  return (
    <label className="flex items-center justify-between gap-4 py-3">
      <span className="min-w-0">
        <span className="block text-[14px] font-medium leading-5 text-ink">{field.label}</span>
        <span className="block text-[13px] leading-5 text-stone-500">{field.hint}</span>
      </span>
      {manager ? (
        <span className="relative shrink-0">
          <input type="number" min="0" max="100" step="1" aria-label={name} value={value ?? ""} onChange={(event) => onChange(event.target.value)} className="field !w-20 !pr-8 text-right tabular-nums" />
          <span aria-hidden className="absolute right-3 top-1/2 -translate-y-1/2 text-[14px] text-stone-500">%</span>
        </span>
      ) : <span className="shrink-0 text-[14px] font-medium tabular-nums text-ink">{shown}%</span>}
    </label>
  );
}

/** How this role is screened (guide §6.5). Admins and HR managers edit it; everyone else reads it. */
export default function ScreeningSettings({ jobId, config, manager, loadError, onReload, onSaved, onClose }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const weights = draft ?? (config ? { ...weightValues(config), weight_ai_review: config.weight_ai_review ?? 50 } : {});
  const localError = config ? weightsError(weights) || (validAiWeight(weights.weight_ai_review) ? "" : "The AI review share is a whole number from 0 to 100.") : "";
  const changed = Boolean(config && draft && [...WEIGHT_FIELDS, AI_SHARE].some((field) => Number(config[field.key]) !== Number(draft[field.key])));

  const save = async (what, payload, said) => {
    setBusy(what);
    setError("");
    try {
      onSaved(await cvAnalysisApi.updateConfig(jobId, payload));
      if (what === "weights") setDraft(null);
      toast(said);
    } catch (problem) {
      setError(problem.field?.("weights") || problem.message);
    } finally {
      setBusy("");
    }
  };
  const saveMode = (automated) => save("mode", { mode: automated ? "automated" : "manual" }, { title: automated ? "Automated hiring on" : "Manual hiring", message: automated ? "New CVs at or above the threshold are shortlisted and invited automatically." : "Your team moves candidates from stage to stage." });
  const saveFlag = (key, value) => save(key, { [key]: value }, { title: "Setting saved", message: value ? "Turned on." : "Turned off." });
  const saveWeights = () => save("weights", { ...weightValues(weights), weight_ai_review: Number(weights.weight_ai_review) }, { title: "Weights saved", message: "Every analysed CV of this role is being re-scored in the background." });
  const setWeight = (key, value) => {
    setError("");
    setDraft({ ...weights, [key]: value });
  };

  return (
    <Drawer
      title="Scoring settings"
      subtitle={manager ? "Changes take effect on the next analysis" : "Only company admins and HR managers can change these settings."}
      onClose={onClose}
      footer={manager && config && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={saveWeights} disabled={!changed || Boolean(localError) || busy === "weights"} className="btn-primary">{busy === "weights" && <Loader2 size={16} className="animate-spin" />} Save weights</button>
          {changed && <button type="button" onClick={() => { setDraft(null); setError(""); }} className="btn-ghost">Reset</button>}
          {changed && !localError && <p className="text-[13px] leading-5 text-stone-500">Saving re-scores every analysed CV of this role in the background.</p>}
        </div>
      )}
    >
      {!config ? (loadError ? <Notice tone="danger" onRetry={onReload}>{loadError.message}</Notice> : <Loading label="Loading screening settings" />) : (
        <div className="space-y-6">
          {error && <Notice tone="danger">{error}</Notice>}
          <SettingList label="What happens by itself">
            <SettingRow title="Automated hiring" description={HIRING_MODES.find((m) => m.value === "automated").description} checked={config.mode === "automated"} disabled={busy === "mode"} readOnly={!manager} onChange={saveMode} />
            {FLAGS.map((f) => <SettingRow key={f.key} title={f.title} description={f.description} checked={Boolean(config[f.key])} disabled={busy === f.key} readOnly={!manager} onChange={(value) => saveFlag(f.key, value)} />)}
          </SettingList>
          <section>
            <div className="flex items-baseline justify-between gap-4">
              <h3 className="text-[14px] font-medium text-ink">Rule-based scoring weights</h3>
              <span className={`text-[13px] font-medium tabular-nums ${weightsTotal(weights) === 100 ? "text-stone-500" : "text-amber-800"}`}>{weightsTotal(weights)} / 100</span>
            </div>
            <div className="mt-1 divide-y divide-[var(--line)]">
              {WEIGHT_FIELDS.map((field) => <Weight key={field.key} field={field} name={`${field.label} weight`} value={weights[field.key]} shown={config[field.key]} manager={manager} onChange={(value) => setWeight(field.key, value)} />)}
              <Weight field={AI_SHARE} name={AI_SHARE.label} value={weights[AI_SHARE.key]} shown={config[AI_SHARE.key]} manager={manager} onChange={(value) => setWeight(AI_SHARE.key, value)} />
            </div>
            {localError && <p role="alert" className="mt-2 text-[13px] text-amber-800">{localError}</p>}
          </section>
        </div>
      )}
    </Drawer>
  );
}
