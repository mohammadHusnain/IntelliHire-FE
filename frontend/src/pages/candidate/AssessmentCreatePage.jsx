// The assessment form (Module 14). Sending it stores the form and starts writing the questions in the background;
// the next screen waits for them.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, Sparkles } from "lucide-react";
import { Card, PageHeader } from "@/components/app/primitives";
import SkillsInput from "@/components/jobs/SkillsInput";
import { Choice, Err, Field } from "@/components/candidate/assessments/parts";
import { assessmentsApi as api } from "@/api/assessmentsApi";
import { DIFFICULTIES, DURATIONS, LIMITS, QUESTION_COUNTS, SKILL_SUGGESTIONS, clampNumber, emptyForm, toPayload, validateForm } from "@/lib/assessments";

/** A preset chip row plus a number box, so a candidate can pick 20 or type 25. */
function NumberChoice({ id, label, presets, value, onChange, min, max, unit, error }) {
  return (
    <Field label={label} htmlFor={id} error={error}>
      <div className="flex flex-wrap items-center gap-2">
        <Choice label={label} options={presets.map((n) => ({ value: n, label: `${n}` }))} value={Number(value)} onChange={onChange} />
        <span className="text-[12px] text-stone-400">or</span>
        <span className="inline-flex items-center gap-2">
          <input id={id} type="number" inputMode="numeric" min={min} max={max} value={value} aria-invalid={error ? "true" : undefined}
            onChange={(e) => onChange(e.target.value)} onBlur={() => onChange(clampNumber(value, min, max) || presets[1])} className="field !h-10 w-24 text-[14px]" />
          <span className="text-[12.5px] text-stone-500">{unit}</span>
        </span>
      </div>
    </Field>
  );
}

export default function AssessmentCreatePage() {
  const navigate = useNavigate();
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [runningId, setRunningId] = useState("");
  const set = (key) => (value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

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
      navigate(`/candidate/assessments/${created.id}`);
    } catch (e) {
      if (e.code === "generation_in_progress") {
        setRunningId(e.field?.("assessment_id") || "");
        setError("Another assessment is still being written. Wait for it to finish.");
      } else if (e.status === 429) setError("You have reached today's limit of new assessments. Try again later.");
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

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <PageHeader eyebrow="Practice" title={<>New <em>assessment</em></>}
        subtitle="Tell us the role and what to test. The AI writes the questions; you sit the test when you are ready, and the clock only starts then." />
      <Card className="max-w-3xl space-y-6 p-6">
        <Field label="Assessment title" htmlFor="as-title" error={errors.title}>
          <input id="as-title" value={form.title} maxLength={LIMITS.title} onChange={(e) => set("title")(e.target.value)} className="field" placeholder="For example: React.js Developer Assessment" aria-invalid={errors.title ? "true" : undefined} />
        </Field>
        <Field label="Job role / position" htmlFor="as-role" error={errors.job_role}>
          <input id="as-role" value={form.job_role} maxLength={LIMITS.role} onChange={(e) => set("job_role")(e.target.value)} className="field" placeholder="For example: Frontend Developer" aria-invalid={errors.job_role ? "true" : undefined} />
        </Field>
        <Field label="Job description" htmlFor="as-description" hint="Optional. Paste the responsibilities and requirements; the questions follow them." error={errors.job_description}>
          <textarea id="as-description" value={form.job_description} maxLength={LIMITS.description} rows={5} onChange={(e) => set("job_description")(e.target.value)} className="field !h-auto py-3" />
          <p className="mt-1 text-right text-[11.5px] text-stone-400">{form.job_description.length}/{LIMITS.description}</p>
        </Field>
        <div>
          <SkillsInput id="as-skills" label="Technologies and skills to test" value={form.skills} onChange={set("skills")} suggestions={SKILL_SUGGESTIONS} max={LIMITS.skills} error={errors.skills} />
        </div>
        <Field label="Difficulty">
          <Choice label="Difficulty" options={DIFFICULTIES} value={form.difficulty} onChange={set("difficulty")} />
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <NumberChoice id="as-count" label="Number of questions" presets={QUESTION_COUNTS} value={form.question_count} onChange={set("question_count")}
            min={LIMITS.minQuestions} max={LIMITS.maxQuestions} unit="questions" error={errors.question_count} />
          <NumberChoice id="as-minutes" label="Time allowed" presets={DURATIONS} value={form.duration_minutes} onChange={set("duration_minutes")}
            min={LIMITS.minMinutes} max={LIMITS.maxMinutes} unit="minutes" error={errors.duration_minutes} />
        </div>
        <Field label="Additional instructions" htmlFor="as-instructions" hint="Optional. For example: focus on hooks and performance, avoid trivia.">
          <textarea id="as-instructions" value={form.instructions} maxLength={LIMITS.instructions} rows={3} onChange={(e) => set("instructions")(e.target.value)} className="field !h-auto py-3" />
        </Field>

        {error && <Err message={error} />}
        {runningId && <Link to={`/candidate/assessments/${runningId}`} className="inline-block text-[13px] font-semibold text-brand underline">Go to the one being written</Link>}

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy} className="btn-primary">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} Generate assessment
          </button>
          <Link to="/candidate/assessments" className="btn-secondary">Cancel</Link>
          <p className="text-[12px] text-stone-400">Writing 20 questions usually takes under a minute.</p>
        </div>
      </Card>
    </form>
  );
}
