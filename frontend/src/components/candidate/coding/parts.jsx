import { Badge } from "@/components/app/primitives";
import { CASE_LABEL, STATUS_LABEL, STATUS_TONE, caseTone, formatMemory, formatMs } from "@/lib/coding";

export const StatusBadge = ({ status }) => <Badge tone={STATUS_TONE[status] || "neutral"}>{STATUS_LABEL[status] || status}</Badge>;
export const CaseBadge = ({ status }) => <Badge tone={caseTone(status)}>{CASE_LABEL[status] || status}</Badge>;

/** A block of program text: input, expected output, what was printed, an error. Keeps whitespace, scrolls instead of growing. */
export function Pre({ label, children, tone }) {
  const text = children == null || children === "" ? "(empty)" : children;
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[13px] leading-5 text-stone-500">{label}</p>
      <pre
        className={`max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-xl px-3 py-2 font-mono text-[13px] leading-5 ${tone === "error" ? "bg-red-50 text-red-800" : "bg-stone-100 " + (text === "(empty)" ? "text-stone-500" : "text-ink")}`}
      >
        {text}
      </pre>
    </div>
  );
}

/** One visible test: its verdict and the data to compare. Hidden tests are shown with `HiddenCase` (the verdict only). */
export function CaseCard({ result, number }) {
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-[14px] font-medium text-ink">Test {number}</span>
        <CaseBadge status={result.status} />
        {result.time_ms != null && <span className="text-[13px] text-stone-500">{formatMs(result.time_ms)}{result.memory_kb != null ? `, ${formatMemory(result.memory_kb)}` : ""}</span>}
        {result.note && <span className="text-[13px] text-stone-500">{result.note}</span>}
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <Pre label="Input">{result.input ?? ""}</Pre>
        <Pre label="Expected output">{result.expected_output}</Pre>
        <Pre label="Your output">{result.actual ?? result.actual_output}</Pre>
      </div>
      {result.error && <div className="mt-3"><Pre label="Error" tone="error">{result.error}</Pre></div>}
    </li>
  );
}

export const HiddenCase = ({ result, number }) => (
  <li className="flex min-h-[48px] flex-wrap items-center gap-x-3 gap-y-1 py-2">
    <span className="text-[14px] font-medium text-ink">Hidden test {number}</span>
    <CaseBadge status={result.status} />
    <span className="text-[13px] text-stone-500">{formatMs(result.time_ms)}</span>
  </li>
);
