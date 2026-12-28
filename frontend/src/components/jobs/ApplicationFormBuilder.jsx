import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { ActionDialog, FormField, FormSection, Notice, Select } from "@/components/app/primitives";
import { jobFieldsApi } from "@/api/jobFieldsApi";
import { LIMITS, blankFieldForm, fieldBody, fieldProblems, fieldTypeLabel, formFromField, isChoiceType, isTextType, mapFieldErrors, FIELD_TYPES } from "@/lib/jobMap";
import { toast } from "@/store/toastStore";

const ALWAYS_ASKED = ["Full name", "Email", "Phone number", "Highest education level", "Institution", "Graduation year", "CV"];

const iconButton = "icon-btn flex h-11 w-11 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 hover:text-ink disabled:opacity-40 sm:h-9 sm:w-9";

/** A question written on a role that is not saved yet, in the same shape as a server field. */
const localField = (id, form) => ({
  id, label: form.label.trim(), type: form.type, required: Boolean(form.required), helpText: form.helpText.trim(),
  options: isChoiceType(form.type) ? form.options.map((o) => o.trim()) : [],
  maxLength: isTextType(form.type) && form.maxLength !== "" ? Number(form.maxLength) : null,
});

/**
 * The questions HR adds to a job's application form (after the fixed ones). For a saved role everything goes through
 * the server: the list only changes from what the server returns, and the server's lock messages are shown as they are.
 * `job` is { id, status, applicationsCount, customFields }.
 *
 * A new role (`job` without an id) keeps its questions here until the role is saved: `onChanged` hands the list to
 * the page, which adds them to the server right after creating the role (see `fieldBody` / `formFromField`).
 */
export default function ApplicationFormBuilder({ job: given, canEdit, onChanged }) {
  const job = given?.id ? given : { id: null, status: "draft", applicationsCount: 0, customFields: given?.customFields || [] };
  const local = job.id === null;
  const nextLocalId = useRef(1);
  const [fields, setFields] = useState(job.customFields);
  const [editor, setEditor] = useState(null); // null | { id: null | number, form, errors, error }
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(null);

  const closed = job.status === "closed";
  const expired = job.expired;
  const editable = canEdit && !closed && !expired;
  const locked = job.applicationsCount > 0; // applications exist: the server limits which changes are safe
  const full = fields.length >= LIMITS.customFields;

  const apply = (next) => {
    setFields(next);
    onChanged?.(next);
  };

  /** Reads the list again from the server (after a refusal or a delete), so what is shown is what is stored. */
  const reload = async () => {
    if (local) return;
    try {
      apply(await jobFieldsApi.list(job.id));
    } catch {
      /* keep what is shown; the next action reports the problem */
    }
  };

  const open = (field) =>
    setEditor(field ? { id: field.id, form: formFromField(field), errors: {}, error: "", original: field } : { id: null, form: blankFieldForm(), errors: {}, error: "", original: null });

  const set = (key, value) => setEditor((e) => ({ ...e, form: { ...e.form, [key]: value }, errors: { ...e.errors, [key]: "" }, error: "" }));

  const save = async (event) => {
    event.preventDefault();
    if (busy) return;
    const problems = fieldProblems(editor.form);
    if (Object.keys(problems).length) return setEditor((e) => ({ ...e, errors: problems }));
    if (local) {
      const field = localField(editor.id ?? `new-${nextLocalId.current++}`, editor.form);
      apply(editor.id === null ? [...fields, field] : fields.map((f) => (f.id === field.id ? field : f)));
      setEditor(null);
      return;
    }
    setBusy(true);
    try {
      const body = fieldBody(editor.form);
      if (editor.id === null) {
        const created = await jobFieldsApi.add(job.id, body);
        apply([...fields, created]);
        toast({ title: "Question added", message: `“${created.label}” is now on the application form.` });
      } else {
        const updated = await jobFieldsApi.update(job.id, editor.id, body);
        apply(fields.map((f) => (f.id === updated.id ? updated : f)));
        toast({ title: "Question updated", message: `“${updated.label}” was saved.` });
      }
      setEditor(null);
    } catch (error) {
      const mapped = mapFieldErrors(error.fieldErrors);
      const known = ["label", "type", "required", "options", "helpText", "maxLength"].some((k) => mapped[k]);
      setEditor((e) => ({ ...e, errors: known ? mapped : e.errors, error: known ? "" : error.message }));
      if (error.status === 409 || error.status === 404) await reload();
    } finally {
      setBusy(false);
    }
  };

  const move = async (index, delta) => {
    if (busy) return;
    const ids = fields.map((f) => f.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    if (local) return apply(ids.map((id) => fields.find((f) => f.id === id)));
    setBusy(true);
    try {
      apply(await jobFieldsApi.reorder(job.id, ids));
    } catch (error) {
      toast({ type: "error", title: "Couldn't reorder", message: error.message });
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (local) {
      apply(fields.filter((f) => f.id !== removing.id));
      return setRemoving(null);
    }
    setBusy(true);
    try {
      await jobFieldsApi.remove(job.id, removing.id);
      toast({ type: "warning", title: "Question removed", message: `“${removing.label}” is no longer on the form.` });
      setRemoving(null);
      await reload();
    } catch (error) {
      toast({ type: "warning", title: "Nothing changed", message: error.message });
      setRemoving(null);
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const form = editor?.form;
  const editingLocked = editor && editor.id !== null && locked; // a question that candidates may already have answered

  return (
    <FormSection id="role-questions" title="Application form" hint="Candidates always answer the basics. Add your own questions below.">
      <div className="space-y-1 text-[13px] leading-5 text-stone-500">
        <p><span className="font-medium text-ink">Always asked:</span> {ALWAYS_ASKED.join(", ")}.</p>
        {local && <p>Your questions are added when you save or publish the role.</p>}
      </div>

      {(closed || expired) && <Notice>{closed ? "This role is closed, so its form is read-only. Reopen it to change the form." : "The deadline passed, so the form can't be changed. Close the role and reopen it with a new deadline."}</Notice>}
      {editable && locked && (
        <Notice tone="warning">This role has {job.applicationsCount} {job.applicationsCount === 1 ? "application" : "applications"}. Questions can no longer be deleted, change type, become required or lose options, and new questions must be optional. You can still change labels, help text and order, and add options.</Notice>
      )}

      {fields.length === 0 && !editor ? (
        <p className="border-t border-[var(--line)] pt-5 text-[14px] text-stone-600">No extra questions yet.</p>
      ) : fields.length > 0 && (
        <ol className="divide-y divide-[var(--line)] border-y border-[var(--line)]" aria-label="Custom questions">
          {fields.map((f, i) => (
            <li key={f.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:gap-4">
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <p className="text-[14px] font-medium leading-5 text-ink">{f.label}</p>
                <p className="text-[13px] leading-5 text-stone-500">{fieldTypeLabel(f.type)}{f.required && ", Required"}{f.options.length > 0 && `: ${f.options.join(", ")}`}</p>
                {f.helpText && <p className="text-[13px] leading-5 text-stone-500">{f.helpText}</p>}
              </div>
              {editable && (
                <div className="-ml-3 flex shrink-0 items-center sm:-mr-2 sm:ml-0">
                  <button type="button" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Move ${f.label} up`} className={iconButton}><ArrowUp size={16} /></button>
                  <button type="button" disabled={busy || i === fields.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${f.label} down`} className={iconButton}><ArrowDown size={16} /></button>
                  <button type="button" disabled={busy} onClick={() => open(f)} aria-label={`Edit ${f.label}`} className={iconButton}><Pencil size={16} /></button>
                  {!locked && <button type="button" disabled={busy} onClick={() => setRemoving(f)} aria-label={`Delete ${f.label}`} className={iconButton}><Trash2 size={16} /></button>}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      {editor && (
        <form onSubmit={save} noValidate className="space-y-5 rounded-xl bg-stone-50 p-4 sm:p-5" aria-label={editor.id === null ? "New question" : "Edit question"}>
          <FormField label="Question" htmlFor="q-label" error={editor.errors.label}>
            <input id="q-label" value={form.label} maxLength={LIMITS.fieldLabel} onChange={(e) => set("label", e.target.value)} aria-invalid={editor.errors.label ? "true" : undefined} className="field" placeholder="e.g. LinkedIn profile URL" autoFocus />
          </FormField>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField label="Answer type" htmlFor="q-type" error={editor.errors.type}>
              <Select
                id="q-type"
                value={form.type}
                disabled={editingLocked}
                invalid={Boolean(editor.errors.type)}
                onChange={(type) => setEditor((s) => ({ ...s, form: { ...s.form, type, options: isChoiceType(type) ? s.form.options : [], maxLength: isTextType(type) ? s.form.maxLength : "" }, errors: { ...s.errors, type: "" } }))}
                options={FIELD_TYPES}
                search={false}
              />
              {editingLocked && <p className="mt-1.5 text-[13px] leading-5 text-stone-500">The type can&apos;t change once applications exist.</p>}
            </FormField>
            {isTextType(form.type) && (
              <FormField label="Maximum length (optional)" htmlFor="q-max" error={editor.errors.maxLength}>
                <input id="q-max" type="number" min="1" max={LIMITS.fieldMaxLength} value={form.maxLength} onChange={(e) => set("maxLength", e.target.value)} aria-invalid={editor.errors.maxLength ? "true" : undefined} className="field" />
              </FormField>
            )}
          </div>
          {isChoiceType(form.type) && (
            <FormField label={`Options (${LIMITS.options.min} to ${LIMITS.options.max})`} error={editor.errors.options}>
              <ul className="space-y-2">
                {form.options.map((o, i) => (
                  <li key={i} className="flex gap-1">
                    <input aria-label={`Option ${i + 1}`} value={o} maxLength={LIMITS.option} onChange={(e) => set("options", form.options.map((x, j) => (j === i ? e.target.value : x)))} className="field" />
                    {!(editingLocked && editor.original?.options.includes(o)) && (
                      <button type="button" onClick={() => set("options", form.options.filter((_, j) => j !== i))} aria-label={`Remove option ${i + 1}`} className={`${iconButton} shrink-0`}><X size={16} /></button>
                    )}
                  </li>
                ))}
              </ul>
              <button type="button" disabled={form.options.length >= LIMITS.options.max} onClick={() => set("options", [...form.options, ""])} className="btn-secondary mt-2"><Plus size={16} /> Add option</button>
              {editingLocked && <p className="mt-1.5 text-[13px] leading-5 text-stone-500">Existing options can&apos;t be removed or renamed once applications exist; you can add more.</p>}
            </FormField>
          )}
          <FormField label="Help text (optional)" htmlFor="q-help" error={editor.errors.helpText}>
            <input id="q-help" value={form.helpText} maxLength={LIMITS.helpText} onChange={(e) => set("helpText", e.target.value)} aria-invalid={editor.errors.helpText ? "true" : undefined} className="field" />
          </FormField>
          <div>
            <label className="flex min-h-[24px] items-center gap-3 text-[14px] text-ink">
              <input type="checkbox" checked={form.required} disabled={locked && !(editor.original?.required)} onChange={(e) => set("required", e.target.checked)} className="h-4 w-4 accent-ink" /> Candidates must answer this
            </label>
            {locked && !(editor.original?.required) && <p className="mt-1 text-[13px] leading-5 text-stone-500">A question can&apos;t become required once applications exist.</p>}
            {editor.errors.required && <p role="alert" className="mt-1 text-[13px] text-red-700">{editor.errors.required}</p>}
          </div>
          {editor.error && <Notice tone="danger">{editor.error}</Notice>}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="btn-dark">{busy && <Loader2 size={16} className="animate-spin" />} {editor.id === null ? "Add question" : "Save question"}</button>
            <button type="button" onClick={() => setEditor(null)} disabled={busy} className="btn-secondary">Cancel</button>
          </div>
        </form>
      )}

      {editable && !editor && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => open(null)} disabled={full || busy} className="btn-secondary"><Plus size={16} /> Add a question</button>
          {full && <span className="text-[13px] text-stone-500">A role can have at most {LIMITS.customFields} extra questions.</span>}
        </div>
      )}

      {removing && (
        <ActionDialog title={`Delete “${removing.label}”?`} message="The question is removed from the form." confirmLabel="Delete question" tone="danger" busy={busy} onConfirm={remove} onClose={() => !busy && setRemoving(null)} />
      )}
    </FormSection>
  );
}
