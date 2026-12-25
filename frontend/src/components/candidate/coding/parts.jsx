import { Loader2 } from "lucide-react";
import { Badge } from "@/components/app/primitives";
import { CASE_LABEL, STATUS_LABEL, STATUS_TONE, caseTone, formatMemory, formatMs, formatScore, scoreToneFor } from "@/lib/coding";

export { Busy, Err, Choice, Field } from "@/components/candidate/assessments/parts";

export const StatusBadge = ({ status }) => <Badge tone={STATUS_TONE[status] || "neutral"}>{STATUS_LABEL[status] || status}</Badge>;
export const ScoreBadge = ({ value }) => <Badge tone={scoreToneFor(value)}>{formatScore(value)}</Badge>;
export const CaseBadge = ({ status }) => <Badge tone={caseTone(status)}>{CASE_LABEL[status] || status}</Badge>;

/** A block of program text: input, expected output, what was printed, an error. Keeps whitespace, scrolls instead of growing. */
export function Pre({ label, children, tone }) {
  const text = children == null || children === "" ? "(empty)" : children;
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-stone-400">{label}</p>
      <pre
        className={`max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-lg border p-2.5 font-mono text-[12.5px] leading-relaxed ${tone === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-[var(--line)] bg-stone-50 text-stone-800"} ${text === "(empty)" ? "italic text-stone-400" : ""}`}
      >
        {text}
      </pre>
    </div>
  );
}

/** One visible test: its verdict and the data to compare. Hidden tests are shown with `HiddenCase` (the verdict only). */
export function CaseCard({ result, number }) {
  const input = result.input ?? "";
  const passed = result.status === "passed";
  return (
    <li className={`rounded-xl border p-3 ${passed ? "border-emerald-200 bg-emerald-50/40" : "border-red-200 bg-red-50/30"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold text-ink">Test {number}</span>
        <CaseBadge status={result.status} />
        {result.time_ms != null && <span className="text-[11.5px] text-stone-500">{formatMs(result.time_ms)}{result.memory_kb != null ? ` · ${formatMemory(result.memory_kb)}` : ""}</span>}
        {result.note && <span className="text-[11.5px] text-stone-400">{result.note}</span>}
      </div>
      <div className="mt-2 grid gap-2 md:grid-cols-3">
        <Pre label="Input">{input}</Pre>
        <Pre label="Expected output">{result.expected_output}</Pre>
        <Pre label="Your output">{result.actual ?? result.actual_output}</Pre>
      </div>
      {result.error && <div className="mt-2"><Pre label="Error" tone="error">{result.error}</Pre></div>}
    </li>
  );
}

export const HiddenCase = ({ result, number }) => (
  <li className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--line)] bg-white px-3 py-2.5">
    <span className="text-[13px] font-semibold text-ink">Hidden test {number}</span>
    <CaseBadge status={result.status} />
    <span className="text-[11.5px] text-stone-500">{formatMs(result.time_ms)}</span>
  </li>
);

export const Spinner = ({ label }) => (
  <span className="inline-flex items-center gap-2 text-[13px] text-stone-500" role="status">
    <Loader2 size={15} className="animate-spin text-brand" /> {label}
  </span>
);
