import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Panel } from "@/components/app/SettingsLayout";
import { FormField, Notice, PageState } from "@/components/app/primitives";
import { platformAdminApi } from "@/api/platformAdminApi";
import { useRemote } from "@/hooks/useRemote";
import { AI_SETTING_FIELDS, AI_SETTING_GROUPS, aiSettingsChanges, tokenProblems } from "@/lib/platformMap";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";
import TokenLimits from "./TokenLimits";

/** Which models answer, and how far they may go. Only what changed is sent. */
export default function Models() {
  const remote = useRemote((o) => platformAdminApi.aiSettings(o), []);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(0);
  const [errors, setErrors] = useState({});
  const [general, setGeneral] = useState("");
  const [checked, setChecked] = useState(false); // after a refused save, each token limit says what is wrong with it
  const base = remote.data;
  const values = draft ?? base;

  if (!values) return remote.status === "error" ? <PageState kind="error" message={remote.error.message} onRetry={remote.reload} /> : <PageState title="Loading the AI settings" />;

  const changes = aiSettingsChanges(values, base);
  const dirty = Object.keys(changes).length > 0;
  const problems = tokenProblems(values.max_tokens);
  const clearErrors = () => { setErrors({}); setGeneral(""); setChecked(false); };
  const set = (key, value) => { setDraft({ ...values, [key]: value }); setErrors((x) => ({ ...x, [key]: "" })); setGeneral(""); };

  const save = async () => {
    clearErrors();
    const [wrong] = Object.keys(problems);
    if (wrong) {
      setChecked(true);
      document.getElementById(`ai-tokens-${wrong}`)?.focus(); // the save bar is always in view, this field may not be
      return;
    }
    setBusy(true);
    try {
      const result = await platformAdminApi.updateAiSettings(changes);
      setDraft(null);
      setSaved((n) => n + 1);
      remote.reload();
      toast({ title: "AI settings saved", message: `Recorded in the activity log. Provider: ${result.provider}.` });
    } catch (problem) {
      const fieldErrors = {};
      for (const field of AI_SETTING_FIELDS) {
        const message = problem.field?.(field.key);
        if (message) fieldErrors[field.key] = message;
      }
      setErrors(fieldErrors);
      if (Object.keys(fieldErrors).length === 0) setGeneral(problem.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Notice>API keys are not stored here and are never shown. They are read from the server's environment.</Notice>
      {AI_SETTING_GROUPS.map((group, i) => (
        <Panel key={group.title} title={group.title} hint={group.hint} saved={i === 0 ? saved : 0}>
          <div className="grid gap-5 sm:grid-cols-2">
            {AI_SETTING_FIELDS.filter((field) => field.group === group.title).map((field) => field.kind === "tokens" ? (
              <div key={field.key} className="sm:col-span-2">
                <TokenLimits value={values[field.key] || {}} problems={checked ? problems : {}} onChange={(limits) => set(field.key, limits)} />
                {errors[field.key] && <p role="alert" className="mt-3 text-[13px] text-red-700">{errors[field.key]}</p>}
              </div>
            ) : (
              <FormField key={field.key} label={field.label} htmlFor={`ai-${field.key}`} error={errors[field.key]}>
                <input id={`ai-${field.key}`} type={field.kind === "number" ? "number" : "text"} step={field.step} placeholder={field.hint} value={values[field.key] ?? ""} onChange={(e) => set(field.key, e.target.value)} className="field" />
              </FormField>
            ))}
          </div>
        </Panel>
      ))}
      {general && <Notice tone="danger">{general}</Notice>}
      {remote.status === "error" && <Notice tone="danger" title={remote.error.message} onRetry={remote.reload} />}
      <div className="save-bar">
        <button type="button" onClick={save} disabled={!dirty || busy} className="btn-primary">{busy && <Loader2 size={16} className="animate-spin" />} Save</button>
        {dirty && <button type="button" onClick={() => { setDraft(null); clearErrors(); }} className="btn-secondary">Reset</button>}
        <span className="save-state text-stone-500">{dirty ? "You have unsaved changes" : base.updated_at && `Last changed ${formatDate(base.updated_at)}`}</span>
      </div>
    </>
  );
}
