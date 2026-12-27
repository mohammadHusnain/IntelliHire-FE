// The coding challenge form (Module 15). Sending it stores the form and starts writing the problem in the background;
// the next screen waits for it.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Choice, FactList, FormField, FormSection, Notice, NumberChoice, PageHeader, SideLayout } from "@/components/app/primitives";
import { codingApi as api } from "@/api/codingApi";
import { useRemote } from "@/hooks/useRemote";
import { DIFFICULTIES, DURATIONS, LANGUAGES, LIMITS, difficultyLabel, emptyForm, generationMessage, kindLabel, kindsFor, languageLabel, toPayload, validateForm, withLanguage } from "@/lib/coding";
import { clampNumber } from "@/lib/assessments";
import { focusFirstError } from "@/lib/focusFirstError";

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
    if (Object.keys(found).length) return focusFirstError();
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
        if (Object.keys(fields).length) {
          setErrors(fields);
          focusFirstError();
        }
        setError(e.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const languageOptions = LANGUAGES.map((l) => ({ ...l, hint: available[l.value] === false ? "Not available on this server" : undefined, disabled: available[l.value] === false }));

  const kind = form.language === "sql" ? "database" : form.kind;

  const summary = (
    <div className="wide-only rounded-2xl border border-[var(--line)] p-5">
      <p className="text-[16px] font-semibold leading-6 text-ink">{difficultyLabel(form.difficulty)} {languageLabel(form.language)} challenge</p>
      <FactList className="mt-3" items={[["Kind", kindLabel(kind)], ["Time", form.duration_minutes && `${form.duration_minutes} min`], ["Topic", form.topic.trim()]]} />
      <p className="mt-4 text-[13px] leading-5 text-stone-500">The problem and its tests are checked by running them, which takes about half a minute. The clock starts only when you start the challenge.</p>
    </div>
  );

  const bar = (
    <div className="space-y-3">
      {error && <Notice tone="danger" action={runningId && <Link to={`/candidate/coding/${runningId}`} className="btn-secondary">Go to the one being written</Link>}>{error}</Notice>}
      <button type="submit" disabled={busy} className="btn-primary btn-lg w-full">{busy && <Loader2 size={16} className="animate-spin" />} Generate challenge</button>
    </div>
  );

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title="New coding challenge" subtitle="Pick a language and a level. The AI writes a problem with tests, and you solve it in the editor."
        actions={<Link to="/candidate/coding" className="btn-secondary">Cancel</Link>} />
      {notReady && <Notice tone="danger" className="mb-6">{generationMessage(languages.data.execution_error)} You can fill in the form, but the problem cannot be written until this is fixed.</Notice>}
      <SideLayout side={summary} bar={bar}>
        <FormSection title="Language and level">
          <FormField label="Language" error={errors.language}>
            <Choice label="Language" options={languageOptions} value={form.language} onChange={(v) => setPicked((f) => withLanguage(f, v))} />
          </FormField>
          <FormField label="Difficulty">
            <Choice label="Difficulty" options={DIFFICULTIES} value={form.difficulty} onChange={set("difficulty")} />
          </FormField>
          <FormField label="Kind of problem" hint={form.language === "sql" ? "SQL challenges are database queries." : undefined}>
            <Choice label="Kind of problem" options={kindsFor(form.language)} value={kind} onChange={set("kind")} />
          </FormField>
        </FormSection>

        <FormSection title="Time and extras">
          <NumberChoice id="co-minutes" label="Time allowed" presets={DURATIONS} value={form.duration_minutes} onChange={set("duration_minutes")}
            onBlur={() => set("duration_minutes")(clampNumber(form.duration_minutes, LIMITS.minMinutes, LIMITS.maxMinutes) || 15)}
            min={LIMITS.minMinutes} max={LIMITS.maxMinutes} unit="minutes" error={errors.duration_minutes} />
          <FormField label="Topic" htmlFor="co-topic" hint="Optional. Something to practise, for example sliding window, recursion or JOINs.">
            <input id="co-topic" value={form.topic} maxLength={LIMITS.topic} onChange={(e) => set("topic")(e.target.value)} className="field" />
          </FormField>
          <FormField label="Additional notes" htmlFor="co-notes" hint="Optional. For example: a problem about strings, no maths tricks.">
            <textarea id="co-notes" value={form.notes} maxLength={LIMITS.notes} rows={3} onChange={(e) => set("notes")(e.target.value)} className="field !h-auto py-3" />
          </FormField>
        </FormSection>
      </SideLayout>
    </form>
  );
}
