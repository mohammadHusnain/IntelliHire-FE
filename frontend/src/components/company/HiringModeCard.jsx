// How a role moves candidates along: manual (people shortlist and invite) or automated (the CV threshold shortlists and
// invites to the AI screening; a screening that passes and fits the requirements is invited to the technical round).
// Presentational: the page decides when the choice is saved. The server's `mode` and `shortlist_threshold`.
import { Bot, Hand, Workflow } from "lucide-react";
import { Card, CardHeader } from "@/components/app/primitives";
import { HIRING_MODES } from "@/lib/cvMap";

const ICONS = { manual: Hand, automated: Bot };

export default function HiringModeCard({ mode, threshold, onMode, onThreshold, thresholdError, disabled = false, readOnlyNote = "" }) {
  return (
    <Card className="p-6">
      <CardHeader icon={Workflow} title="Hiring mode" subtitle="Choose whether people or the platform move candidates from one stage to the next for this role." />
      <div role="radiogroup" aria-label="Hiring mode" className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {HIRING_MODES.map((option) => {
          const Icon = ICONS[option.value];
          const selected = mode === option.value;
          return (
            <button
              key={option.value} type="button" role="radio" aria-checked={selected} disabled={disabled}
              onClick={() => onMode(option.value)}
              className={`rounded-2xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${selected ? "border-brand bg-brand-soft/40 ring-1 ring-brand" : "border-[var(--line)] hover:border-stone-400"}`}
            >
              <span className="flex items-center gap-2 text-[14.5px] font-semibold text-ink"><Icon size={16} className={selected ? "text-brand" : "text-stone-400"} /> {option.label}</span>
              <span className="mt-1.5 block text-[12.5px] leading-relaxed text-stone-600">{option.description}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-5 max-w-xs">
        <label htmlFor="hiring-threshold" className="mb-1.5 block text-[13px] font-medium text-stone-700">CV score threshold</label>
        <div className="relative">
          <input
            id="hiring-threshold" type="number" min="0" max="100" step="1" value={threshold} disabled={disabled}
            onChange={(e) => onThreshold(e.target.value)} aria-invalid={thresholdError ? "true" : undefined} className="field !pr-10"
          />
          <span aria-hidden className="absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-stone-400">%</span>
        </div>
        <p className="mt-1.5 text-[12.5px] text-stone-500">
          {mode === "automated" ? "CVs scoring at or above this are shortlisted and invited automatically." : "Marks which CVs meet the bar. Default 70."}
        </p>
        {thresholdError && <p role="alert" className="mt-1.5 text-[12.5px] text-red-600">{thresholdError}</p>}
      </div>
      {readOnlyNote && <p className="mt-4 text-[12.5px] text-stone-500">{readOnlyNote}</p>}
    </Card>
  );
}
