import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog } from "@/components/app/primitives";
import { RUN_MODES } from "@/lib/cvMap";

/** "Begin CV screening" (guide §6.3). The mode decides how much AI work it costs, so each says what it does. */
export default function RunDialog({ initial, busy, onRun, onClose }) {
  const [mode, setMode] = useState(initial);
  const submit = (event) => {
    event.preventDefault();
    onRun(mode);
  };
  return (
    <Dialog
      title="Begin CV screening?"
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      actions={<button type="submit" disabled={busy} className="btn-primary">{busy && <Loader2 size={16} className="animate-spin" />} {mode === "rescore" ? "Re-score" : "Run screening"}</button>}
    >
      <fieldset className="mt-4">
        <legend className="sr-only">What to screen</legend>
        <div className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)]">
          {RUN_MODES.map((m) => (
            <label key={m.value} className="flex cursor-pointer items-start gap-3 px-4 py-3">
              <input type="radio" name="run-mode" value={m.value} checked={mode === m.value} onChange={() => setMode(m.value)} aria-label={m.label} aria-describedby={`mode-${m.value}`} className="mt-0.5 h-4 w-4 shrink-0 accent-ink" />
              <span>
                <span className="block text-[14px] font-medium leading-5 text-ink">{m.label}</span>
                <span id={`mode-${m.value}`} className="block text-[13px] leading-5 text-stone-500">{m.description}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="mt-4 text-[13px] leading-5 text-stone-500">Analysis runs in the background and uses this company&apos;s daily allowance.</p>
    </Dialog>
  );
}
