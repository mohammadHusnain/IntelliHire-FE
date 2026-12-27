import { Loader2, Play } from "lucide-react";
import { Badge, Notice } from "@/components/app/primitives";
import { runSummary } from "@/lib/coding";
import { CaseBadge, CaseCard, Pre } from "./parts";

const TABS = [["tests", "Test results"], ["custom", "Custom input"]];
const Running = () => <p role="status" className="flex items-center gap-2 py-6 text-[14px] text-stone-500"><Loader2 size={16} aria-hidden className="animate-spin" /> Running your code</p>;

/** What the code did: on the examples, or on the candidate's own input. */
export default function ResultsPanel({ tab, onTab, runsLeft, run, running, error, stdin, onStdin, canRun, onRunCustom, isSql, className = "" }) {
  return (
    <section aria-label="Results" className={`min-h-0 flex-col rounded-2xl border border-[var(--line)] bg-white ${className}`}>
      <div className="flex items-center gap-x-6 border-b border-[var(--line)] px-5">
        <div className="flex gap-6" role="tablist" aria-label="Results">
          {TABS.map(([value, label]) => (
            <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => onTab(value)}
              className={`-mb-px h-11 border-b-2 text-[14px] font-medium transition-colors focus-visible:!outline-offset-[-2px] ${tab === value ? "border-ink text-ink" : "border-transparent text-stone-500 hover:text-ink"}`}>
              {label}
            </button>
          ))}
        </div>
        <span className="ml-auto text-right text-[13px] tabular-nums text-stone-500">{runsLeft == null ? "" : `${runsLeft} run${runsLeft === 1 ? "" : "s"} left`}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5" role="tabpanel">
        {error && <Notice tone="danger" className="mb-4">{error}</Notice>}
        {tab === "tests" && (running ? <Running /> : !run || run.kind !== "tests" ? (
          <p className="py-6 text-[14px] leading-6 text-stone-500">Press <strong className="font-semibold text-ink">Run tests</strong> to try your code on the examples.</p>
        ) : (
          <>
            <p className="mb-4 flex flex-wrap items-center gap-3 text-[14px] font-semibold text-ink" role="status">
              {runSummary(run)} <Badge tone={run.outcome === "passed" ? "success" : "danger"}>{run.outcome === "passed" ? "All passed" : run.outcome === "failed" ? "Not yet" : "Problem"}</Badge>
            </p>
            <ul className="divide-y divide-[var(--line)]">{run.results.map((r) => <CaseCard key={r.test_id} result={r} number={r.position} />)}</ul>
          </>
        ))}
        {tab === "custom" && (
          <div className="space-y-4">
            <div>
              <label htmlFor="custom-input" className="text-[13px] font-medium leading-5 text-ink">{isSql ? "Extra data (INSERT statements)" : "Your own input"}</label>
              <textarea id="custom-input" value={stdin} onChange={(e) => onStdin(e.target.value)} rows={4} maxLength={20000} className="field mt-2 !h-auto py-2 !font-mono !text-[13px]" spellCheck={false} />
            </div>
            <button type="button" onClick={onRunCustom} disabled={!canRun} className="btn-secondary">
              {running ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Run with this input
            </button>
            {run?.kind === "custom" && !running && (
              <div className="space-y-3" role="status">
                <p className="flex flex-wrap items-center gap-3 text-[14px] font-semibold text-ink">{runSummary(run)} {run.custom.status !== "ok" && <CaseBadge status={run.custom.status === "runtime_error" ? "error" : run.custom.status} />}</p>
                <Pre label="Output">{run.custom.stdout}</Pre>
                {run.custom.stderr && <Pre label="Error" tone="error">{run.custom.stderr}</Pre>}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
