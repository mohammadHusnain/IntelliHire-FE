// The assessment form (Module 14). Sending it stores the form and starts writing the questions in the background;
// the next screen waits for them.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Choice, FactList, FormField, FormSection, Notice, NumberChoice, PageHeader, SideLayout } from "@/components/app/primitives";
import SkillsInput from "@/components/jobs/SkillsInput";
import { assessmentsApi as api } from "@/api/assessmentsApi";
import { DIFFICULTIES, DURATIONS, LIMITS, QUESTION_COUNTS, SKILL_SUGGESTIONS, clampNumber, difficultyLabel, emptyForm, toPayload, validateForm } from "@/lib/assessments";
import { focusFirstError } from "@/lib/focusFirstError";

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
    if (Object.keys(found).length) return focusFirstError();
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

  const clamp = (key, min, max, usual) => () => set(key)(clampNumber(form[key], min, max) || usual);

  const summary = (
    <div className="wide-only rounded-2xl border border-[var(--line)] p-5">
      <p className="text-[16px] font-semibold leading-6 text-ink [overflow-wrap:anywhere]">{form.title.trim() || "New assessment"}</p>
      <FactList className="mt-3" items={[["Role", form.job_role.trim()], ["Skills", form.skills.join(", ")], ["Level", difficultyLabel(form.difficulty)], ["Questions", form.question_count], ["Time", form.duration_minutes && `${form.duration_minutes} min`]]} />
      <p className="mt-4 text-[13px] leading-5 text-stone-500">Writing 20 questions usually takes under a minute. The clock starts only when you start the test.</p>
    </div>
  );

  const bar = (
    <div className="space-y-3">
      {error && <Notice tone="danger" action={runningId && <Link to={`/candidate/assessments/${runningId}`} className="btn-secondary">Go to the one being written</Link>}>{error}</Notice>}
      <button type="submit" disabled={busy} className="btn-primary btn-lg w-full">{busy && <Loader2 size={16} className="animate-spin" />} Generate assessment</button>
    </div>
  );

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title="New assessment" subtitle="Say what to test and the AI writes the questions. You take the test when you are ready."
        actions={<Link to="/candidate/assessments" className="btn-secondary">Cancel</Link>} />
      <SideLayout side={summary} bar={bar}>
        <FormSection title="The job">
          <FormField label="Assessment title" htmlFor="as-title" error={errors.title}>
            <input id="as-title" value={form.title} maxLength={LIMITS.title} onChange={(e) => set("title")(e.target.value)} className="field" placeholder="For example: React.js Developer Assessment" aria-invalid={errors.title ? "true" : undefined} />
          </FormField>
          <FormField label="Job role / position" htmlFor="as-role" error={errors.job_role}>
            <input id="as-role" value={form.job_role} maxLength={LIMITS.role} onChange={(e) => set("job_role")(e.target.value)} className="field" placeholder="For example: Frontend Developer" aria-invalid={errors.job_role ? "true" : undefined} />
          </FormField>
          <FormField label="Job description" htmlFor="as-description" hint="Optional. Paste the responsibilities and requirements; the questions follow them." error={errors.job_description} aside={`${form.job_description.length}/${LIMITS.description}`}>
            <textarea id="as-description" value={form.job_description} maxLength={LIMITS.description} rows={5} onChange={(e) => set("job_description")(e.target.value)} className="field !h-auto py-3" />
          </FormField>
        </FormSection>

        <FormSection title="Skills and level">
          <SkillsInput id="as-skills" label="Technologies and skills to test" value={form.skills} onChange={set("skills")} suggestions={SKILL_SUGGESTIONS} max={LIMITS.skills} error={errors.skills} />
          <FormField label="Difficulty" hint={DIFFICULTIES.find((d) => d.value === form.difficulty)?.hint}>
            <Choice label="Difficulty" options={DIFFICULTIES} value={form.difficulty} onChange={set("difficulty")} />
          </FormField>
        </FormSection>

        <FormSection title="Length and extras">
          <NumberChoice id="as-count" label="Number of questions" presets={QUESTION_COUNTS} value={form.question_count} onChange={set("question_count")}
            onBlur={clamp("question_count", LIMITS.minQuestions, LIMITS.maxQuestions, QUESTION_COUNTS[1])} min={LIMITS.minQuestions} max={LIMITS.maxQuestions} unit="questions" error={errors.question_count} />
          <NumberChoice id="as-minutes" label="Time allowed" presets={DURATIONS} value={form.duration_minutes} onChange={set("duration_minutes")}
            onBlur={clamp("duration_minutes", LIMITS.minMinutes, LIMITS.maxMinutes, DURATIONS[1])} min={LIMITS.minMinutes} max={LIMITS.maxMinutes} unit="minutes" error={errors.duration_minutes} />
          <FormField label="Additional instructions" htmlFor="as-instructions" hint="Optional. For example: focus on hooks and performance, avoid trivia.">
            <textarea id="as-instructions" value={form.instructions} maxLength={LIMITS.instructions} rows={3} onChange={(e) => set("instructions")(e.target.value)} className="field !h-auto py-3" />
          </FormField>
        </FormSection>
      </SideLayout>
    </form>
  );
}
