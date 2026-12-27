import { Link } from "react-router-dom";
import { Card, ScoreRuler } from "@/components/app/primitives";

/** The answer to "what should I do next?": one step, one button. `step` comes from lib/nextStep.js; none yet means it is still being worked out. */
export default function NextStep({ step }) {
  if (!step) {
    return (
      <Card role="status" className="flex min-h-[260px] flex-col p-6 sm:p-8">
        <span className="sr-only">Loading your next step</span>
        <span className="h-4 w-24 rounded bg-stone-100" />
        <span className="mt-4 h-8 w-3/4 rounded bg-stone-100" />
        <span className="mt-4 h-4 w-full rounded bg-stone-100" />
        <span className="mt-2 h-4 w-2/3 rounded bg-stone-100" />
      </Card>
    );
  }
  return (
    <Card aria-labelledby="next-step" className="flex min-h-[260px] flex-col p-6 sm:p-8">
      <p className="text-[14px] text-stone-500">Next step</p>
      <h2 id="next-step" className="mt-1 text-[24px] font-semibold leading-8 tracking-[-0.015em] text-ink sm:text-[28px] sm:leading-9">{step.title}</h2>
      {step.area != null && (
        <div className="mt-4 max-w-sm">
          <p className="text-[14px] text-stone-600">Your lowest area, <span className="font-medium tabular-nums text-ink">{step.area} of 10</span></p>
          <ScoreRuler value={step.area} max={10} className="mt-2" />
        </div>
      )}
      <p className="mt-3 max-w-[60ch] text-[14px] leading-6 text-stone-600">{step.text}</p>
      <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3 pt-6">
        <Link to={step.to} className="btn-primary btn-lg w-full sm:w-auto">{step.action}</Link>
        {step.other && <Link to={step.other.to} className="quiet-link">{step.other.action}</Link>}
      </div>
    </Card>
  );
}
