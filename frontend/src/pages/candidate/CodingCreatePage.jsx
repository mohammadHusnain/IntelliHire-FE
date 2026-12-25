// The coding challenge form (Module 15). Sending it stores the form and starts writing the problem in the background;
// the next screen waits for it.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, Loader2, Sparkles } from "lucide-react";
import { Card, PageHeader } from "@/components/app/primitives";
import { Choice, Err, Field } from "@/components/candidate/coding/parts";
import { codingApi as api } from "@/api/codingApi";
import { useRemote } from "@/hooks/useRemote";
import { DIFFICULTIES, DURATIONS, LANGUAGES, LIMITS, emptyForm, generationMessage, kindsFor, toPayload, validateForm, withLanguage } from "@/lib/coding";
import { clampNumber } from "@/lib/assessments";

export default function CodingCreatePage() {
  const navigate = useNavigate();
  const [picked, setPicked] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [runningId, setRunningId] = useState("");
  const languages = useRemote((o) => api.languages(o), []);
  const available = Object.fromEntries((languages.data?.languages || []).map((l) => [l.id, l.available]));
  const notReady = languages.data && !languages.data.execution_ready;
  const set = (key) => (value) => {
    setPicked((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  // Start on a language that can actually run, not on one the server cannot: derived, so no effect is needed.
  const firstAvailable = languages.data?.execution_ready ? LANGUAGES.find((l) => available[l.value])?.value : undefined;
  const form = available[picked.language] === false && firstAvailable ? withLanguage(picked, firstAvailable) : picked;

  const submit = async (event) => {
    event.preventDefault();
    const found = validateForm(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setError("");
    setRunningId("");
    try {
      const created = await api.create(toPayload(form));
      navigate(`/candidate/coding/${created.id}`);
    } catch (e) {
      if (e.code === "generation_in_progress") {
        setRunningId(e.field?.("challenge_id") || "");
        setError("Another challenge is still being written. Wait for it to finish.");
      } else if (e.status === 429) setError("You have reached today's limit of new challenges. Try again later.");
      else {
        const fields = {};
        for (const name of Object.keys(e.fieldErrors || {})) fields[name] = e.field(name);
        if (Object.keys(fields).length) setErrors(fields);
        setError(e.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const languageOptions = LANGUAGES.map((l) => ({ ...l, hint: available[l.value] === false ? "Not available on this server" : undefined, disabled: available[l.value] === false }));

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <PageHeader eyebrow="Practice" title={<>New coding <em>challenge</em></>}
        subtitle="Pick a language and a level. The AI writes a problem with tests; you write and run code in the editor against the clock, which only starts when you press Start." />
      {notReady && (
        <Card className="flex items-center gap-3 border-amber-200 p-4" role="alert">
          <AlertTriangle size={18} className="shrink-0 text-amber-600" />
          <p className="text-[13px] text-stone-700">{generationMessage(languages.data.execution_error)} You can fill in the form, but the problem cannot be written until this is fixed.</p>
        </Card>
      )}
      <Card className="max-w-3xl space-y-6 p-6">
        <Field label="Language" error={errors.language}>
          <Choice label="Language" options={languageOptions} value={form.language} onChange={(v) => setPicked((f) => withLanguage(f, v))} />
        </Field>
        <Field label="Difficulty">
          <Choice label="Difficulty" options={DIFFICULTIES} value={form.difficulty} onChange={set("difficulty")} />
        </Field>
        <Field label="Kind of problem" hint={form.language === "sql" ? "SQL challenges are database queries." : undefined}>
          <Choice label="Kind of problem" options={kindsFor(form.language)} value={form.language === "sql" ? "database" : form.kind} onChange={set("kind")} />
        </Field>
        <Field label="Time allowed" htmlFor="co-minutes" error={errors.duration_minutes}>
          <div className="flex flex-wrap items-center gap-2">
            <Choice label="Time allowed" options={DURATIONS.map((n) => ({ value: n, label: `${n} min` }))} value={Number(form.duration_minutes)} onChange={set("duration_minutes")} />
            <span className="text-[12px] text-stone-400">or</span>
            <span className="inline-flex items-center gap-2">
              <input id="co-minutes" type="number" inputMode="numeric" min={LIMITS.minMinutes} max={LIMITS.maxMinutes} value={form.duration_minutes} aria-invalid={errors.duration_minutes ? "true" : undefined}
                onChange={(e) => set("duration_minutes")(e.target.value)} onBlur={() => set("duration_minutes")(clampNumber(form.duration_minutes, LIMITS.minMinutes, LIMITS.maxMinutes) || 15)} className="field !h-10 w-24 text-[14px]" />
              <span className="text-[12.5px] text-stone-500">minutes</span>
            </span>
          </div>
        </Field>
        <Field label="Topic" htmlFor="co-topic" hint="Optional. Something to practise, for example sliding window, recursion or JOINs.">
          <input id="co-topic" value={form.topic} maxLength={LIMITS.topic} onChange={(e) => set("topic")(e.target.value)} className="field" />
        </Field>
        <Field label="Additional notes" htmlFor="co-notes" hint="Optional. For example: a problem about strings, no maths tricks.">
          <textarea id="co-notes" value={form.notes} maxLength={LIMITS.notes} rows={3} onChange={(e) => set("notes")(e.target.value)} className="field !h-auto py-3" />
        </Field>

        {error && <Err message={error} />}
        {runningId && <Link to={`/candidate/coding/${runningId}`} className="inline-block text-[13px] font-semibold text-brand underline">Go to the one being written</Link>}

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy} className="btn-primary">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} Generate challenge
          </button>
          <Link to="/candidate/coding" className="btn-secondary">Cancel</Link>
          <p className="text-[12px] text-stone-400">The problem and its tests are checked by running them, which takes about half a minute.</p>
        </div>
      </Card>
    </form>
  );
}
