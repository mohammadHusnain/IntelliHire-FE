import { FormField, FormSection } from "@/components/app/primitives";
import AuthField from "@/components/shared/AuthField";
import SkillsInput from "@/components/jobs/SkillsInput";
import { EDUCATION_LEVELS, EMPLOYMENT_TYPES, LIMITS, WORK_MODES } from "@/lib/jobMap";
import { SelectField, TextArea } from "./fields";

const CURRENCIES = ["PKR", "USD", "GBP", "EUR", "AED", "SAR"];

/**
 * What a role says, in five groups. `form`, `set(key, value)` and `errors` belong to the page. `readOnly`: nothing can
 * change (closed or past its deadline). `locked`: published, so the server refuses changes to some fields.
 */
export default function RoleFields({ form, set, errors, readOnly, locked, departments, suggestions, daysLeft }) {
  const lockHint = locked ? "Can't be changed after publishing" : undefined;
  const text = (key) => ({ value: form[key], onChange: (e) => set(key, e.target.value), error: errors[key], disabled: readOnly });
  const pick = (key) => ({ value: form[key], onChange: (v) => set(key, v), error: errors[key], disabled: readOnly });
  const fixed = { disabled: readOnly || locked, hint: lockHint };

  return (
    <>
      <FormSection id="role-basics" title="The basics">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <AuthField className="sm:col-span-2" label="Role title" maxLength={LIMITS.title} placeholder="e.g. Senior Django Engineer" {...text("title")} />
          <div>
            <AuthField label="Department" list="job-departments" maxLength={LIMITS.department} placeholder="e.g. Engineering" {...text("department")} {...fixed} />
            <datalist id="job-departments">{departments.map((d) => <option key={d} value={d} />)}</datalist>
          </div>
          <SelectField id="job-type" label="Employment type" options={EMPLOYMENT_TYPES} blank="Select…" {...pick("employmentType")} {...fixed} />
          <SelectField id="job-mode" label="Workplace" options={WORK_MODES} blank="Not specified" {...pick("workMode")} {...fixed} />
          <AuthField label="Location" maxLength={LIMITS.location} placeholder={form.workMode === "remote" ? "Optional for remote roles" : "City, Country"} {...text("location")} />
          <AuthField label="Openings" type="number" min="1" max={LIMITS.openings} {...text("openings")} {...fixed} />
        </div>
      </FormSection>

      <FormSection id="role-about" title="About the role" hint="Shown to candidates on the application page.">
        <TextArea id="job-description" label="Description" {...pick("description")} />
        <TextArea id="job-responsibilities" label="Responsibilities" rows={5} hint="One per line." {...pick("responsibilities")} />
      </FormSection>

      <FormSection id="role-person" title="Who you're looking for" hint="CVs are matched against the required skills.">
        <SkillsInput id="job-skills" label="Required skills" suggestions={suggestions} {...pick("requiredSkills")} />
        <SkillsInput id="job-soft-skills" label="Soft skills" hint="Optional, for example communication or leadership." {...pick("softSkills")} />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <AuthField label="Minimum years of experience" type="number" min="0" max={LIMITS.experienceYears} {...text("minExperienceYears")} {...fixed} />
          <SelectField id="job-education" label="Education" options={EDUCATION_LEVELS} {...pick("educationLevel")} {...fixed} />
        </div>
      </FormSection>

      <FormSection id="role-pay" title="Pay" hint="Optional. Whole numbers per year or per month, as you prefer. An amount needs a currency.">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <AuthField label="Salary from" type="number" min="0" {...text("salaryMin")} />
          <AuthField label="Salary to" type="number" min="0" {...text("salaryMax")} />
          <div>
            <AuthField label="Currency" list="job-currencies" maxLength={LIMITS.currency} placeholder="PKR" {...text("salaryCurrency")} onChange={(e) => set("salaryCurrency", e.target.value.toUpperCase())} />
            <datalist id="job-currencies">{CURRENCIES.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
        </div>
        <label className="flex min-h-[24px] items-center gap-3 text-[14px] text-ink">
          <input type="checkbox" checked={form.showSalary} disabled={readOnly} onChange={(e) => set("showSalary", e.target.checked)} className="h-4 w-4 accent-ink" /> Show the salary to candidates
        </label>
      </FormSection>

      <FormSection id="role-deadline" title="Deadline" hint="Applications stop at this time, in your time zone. Needed to publish.">
        <div className="max-w-sm">
          <FormField label="Applications close" htmlFor="job-deadline" error={errors.deadline}>
            <input id="job-deadline" type="datetime-local" value={form.deadline} onChange={(e) => set("deadline", e.target.value)} disabled={readOnly} aria-invalid={errors.deadline ? "true" : undefined} className="field" />
            <p className="mt-1.5 text-[13px] leading-5 text-stone-500">Between 1 hour and about 6 months from now.{daysLeft != null && ` ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left.`}</p>
          </FormField>
        </div>
      </FormSection>
    </>
  );
}
