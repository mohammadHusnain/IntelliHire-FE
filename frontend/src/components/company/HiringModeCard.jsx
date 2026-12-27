// How a role moves candidates along: manual (people shortlist and invite) or automated (the CV threshold shortlists and
// invites to the AI screening; a screening that passes and fits the requirements is invited to the technical round).
// Presentational: the page decides when the choice is saved. The server's `mode` and `shortlist_threshold`.
import { FormField, FormSection } from "@/components/app/primitives";
import { HIRING_MODES } from "@/lib/cvMap";

export default function HiringModeCard({ mode, threshold, onMode, onThreshold, thresholdError, disabled = false, readOnlyNote = "" }) {
  return (
    <FormSection id="role-hiring" title="Hiring mode" hint="Who moves candidates from one stage to the next: people, or the platform.">
      <div role="radiogroup" aria-label="Hiring mode" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {HIRING_MODES.map((option) => {
          const selected = mode === option.value;
          return (
            <button
              key={option.value} type="button" role="radio" aria-checked={selected} disabled={disabled}
              onClick={() => onMode(option.value)}
              className={`rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${selected ? "border-ink bg-stone-50 shadow-[inset_0_0_0_1px_#0D0D0D]" : "border-[#D6D3D1] hover:border-[#A8A29E]"}`}
            >
              <span className="block text-[14px] font-medium leading-5 text-ink">{option.label}</span>
              <span className="mt-1 block text-[13px] leading-5 text-stone-600">{option.description}</span>
            </button>
          );
        })}
      </div>
      <div className="max-w-sm">
        <FormField label="CV score threshold" htmlFor="hiring-threshold" error={thresholdError}>
          <div className="relative w-28">
            <input
              id="hiring-threshold" type="number" min="0" max="100" step="1" value={threshold} disabled={disabled}
              onChange={(e) => onThreshold(e.target.value)} aria-invalid={thresholdError ? "true" : undefined} className="field !pr-9"
            />
            <span aria-hidden className="absolute right-3 top-1/2 -translate-y-1/2 text-[14px] text-stone-500">%</span>
          </div>
          <p className="mt-1.5 text-[13px] leading-5 text-stone-500">
            {mode === "automated" ? "CVs scoring at or above this are shortlisted and invited automatically." : "Marks which CVs meet the bar. Default 70."}
          </p>
        </FormField>
      </div>
      {readOnlyNote && <p className="text-[13px] leading-5 text-stone-500">{readOnlyNote}</p>}
    </FormSection>
  );
}
