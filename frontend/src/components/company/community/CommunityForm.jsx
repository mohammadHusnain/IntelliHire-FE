import { useState } from "react";
import { FormField, FormSection, PageHeader, Segmented } from "@/components/app/primitives";
import { JOIN_MODES, LIMITS, SKILL_MODES, communityBody, communityError } from "@/lib/communityMap";
import { SaveButton } from "./parts";

const emptyFilters = { universities: [], degrees: [], gradYearFrom: "", gradYearTo: "", skills: [], skillMode: "any" };
const emptyForm = { name: "", description: "", mission: "", joinMode: "request", filters: emptyFilters };
const asList = (text) => String(text || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 30);
const asText = (values) => (values || []).join(", ");

/** Create or edit. Only the fields the server takes, and the same checks it makes. */
export default function CommunityForm({ title, initial, onSave, onCancel }) {
  const [form, setForm] = useState(() => ({ ...emptyForm, ...(initial || {}), filters: { ...emptyFilters, ...(initial?.filters || {}) } }));
  // The three list fields are held as the text the user typed, so a comma is never eaten
  // mid-word; they become lists when the form is saved.
  const [lists, setLists] = useState(() => ({
    universities: asText(initial?.filters?.universities),
    degrees: asText(initial?.filters?.degrees),
    skills: asText(initial?.filters?.skills),
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const change = (update) => {
    setForm(update);
    setError(null);
  };
  const set = (key) => (e) => change((f) => ({ ...f, [key]: e.target.value }));
  const setFilter = (key, value) => change((f) => ({ ...f, filters: { ...f.filters, [key]: value } }));
  const setList = (key) => (e) => {
    setLists((l) => ({ ...l, [key]: e.target.value }));
    setError(null);
  };
  const fieldError = (field) => (error?.field === field ? error.message : "");

  const save = async (event) => {
    event.preventDefault();
    const values = { ...form, filters: { ...form.filters, universities: asList(lists.universities), degrees: asList(lists.degrees), skills: asList(lists.skills) } };
    const problem = communityError(values);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      await onSave(communityBody(values));
    } catch (refusal) {
      const field = ["name", "description", "mission"].find((key) => refusal.field?.(key));
      setError({ field: field || "", message: field ? refusal.field(field) : refusal.message });
    } finally {
      setBusy(false);
    }
  };

  const listField = (key, label, placeholder) => (
    <FormField label={`${label}, comma separated`} htmlFor={`community-${key}`}>
      <input id={`community-${key}`} value={lists[key]} onChange={setList(key)} className="field" placeholder={placeholder} />
    </FormField>
  );
  const year = (key, label) => (
    <FormField label={label} htmlFor={`community-${key}`}>
      <input id={`community-${key}`} type="number" min="1950" max="2100" value={form.filters[key] ?? ""} onChange={(e) => setFilter(key, e.target.value)} className="field !w-28 tabular-nums" />
    </FormField>
  );

  return (
    <form onSubmit={save} noValidate>
      <PageHeader title={title} subtitle="Who it is for decides who may ask to join. Leave a requirement empty to let everyone in." />
      <div className="max-w-3xl space-y-6">
        <FormSection title="About the community">
          <FormField label="Name" htmlFor="community-name" error={fieldError("name")}>
            <input id="community-name" value={form.name} maxLength={LIMITS.name} onChange={set("name")} className="field" placeholder="NUST Computer Science 2026" />
          </FormField>
          <FormField label="What it is for" htmlFor="community-mission" error={fieldError("mission")}>
            <input id="community-mission" value={form.mission} maxLength={LIMITS.mission} onChange={set("mission")} className="field" placeholder="Internships and graduate roles for this cohort" />
          </FormField>
          <FormField label="Description" htmlFor="community-description" error={fieldError("description")}>
            <textarea id="community-description" value={form.description} rows={4} maxLength={LIMITS.description} onChange={set("description")} className="field !h-auto py-3" placeholder="What members get, and what you will share here." />
          </FormField>
        </FormSection>

        <FormSection title="How people get in">
          <fieldset>
            <legend className="sr-only">How people get in</legend>
            <div className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)]">
              {JOIN_MODES.map((mode) => (
                <label key={mode.value} className="flex min-h-[48px] cursor-pointer items-center gap-3 px-4 py-3 text-[14px] leading-5 text-ink">
                  <input type="radio" name="join-mode" value={mode.value} checked={form.joinMode === mode.value} onChange={set("joinMode")} className="h-4 w-4 shrink-0 accent-ink" /> {mode.label}
                </label>
              ))}
            </div>
          </fieldset>
        </FormSection>

        <FormSection title="Who may join" hint="Leave empty for no requirement.">
          {listField("universities", "Institutions", "NUST, FAST")}
          {listField("degrees", "Degrees or fields", "Computer Science, Software Engineering")}
          <div>
            <div className="flex flex-wrap gap-4">{year("gradYearFrom", "Graduating from")}{year("gradYearTo", "Graduating to")}</div>
            {fieldError("gradYearFrom") && <p role="alert" className="mt-2 text-[13px] text-red-700">{fieldError("gradYearFrom")}</p>}
          </div>
          {listField("skills", "Skills", "Python, Django")}
          <FormField label="Skill match">
            <Segmented ariaLabel="Skill match" value={form.filters.skillMode} onChange={(value) => setFilter("skillMode", value)} options={SKILL_MODES} />
          </FormField>
        </FormSection>
      </div>
      <div className="save-bar -mb-16">
        <SaveButton busy={busy}>Save</SaveButton>
        <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
        {error && <p role="alert" className="save-state text-red-700">{error.field ? "Something above needs a change." : error.message}</p>}
      </div>
    </form>
  );
}
