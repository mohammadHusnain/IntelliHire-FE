// The two things a candidate looks at while the clock runs: is my work saved, and how long do I have.
import { Check, CloudOff, Loader2, Timer } from "lucide-react";
import { formatClock } from "@/lib/assessments";

export function SaveState({ state }) {
  return (
    <span className="flex items-center gap-1.5 text-[13px] text-stone-500" aria-live="polite">
      {state === "error" ? <><CloudOff size={16} aria-hidden className="text-red-700" /> Not saved, retrying</> : state === "saving" ? <><Loader2 size={16} aria-hidden className="animate-spin" /> Saving</> : <><Check size={16} aria-hidden className="text-emerald-700" /> Saved</>}
    </span>
  );
}

export function TimeLeft({ seconds, low }) {
  return (
    <span role="timer" aria-label="Time left" className={`mr-auto flex h-[var(--btn-h)] items-center gap-2 rounded-xl px-3 text-[16px] font-semibold tabular-nums sm:mr-0 ${low ? "bg-red-50 text-red-700" : "bg-stone-100 text-ink"}`}>
      <Timer size={16} aria-hidden /> {formatClock(seconds)}
    </span>
  );
}
