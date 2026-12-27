import { Loader2, TriangleAlert } from "lucide-react";

const TONES = {
  neutral: "border-[var(--line)] bg-white",
  warning: "border-amber-200 bg-amber-50",
  danger: "border-red-200 bg-red-50",
};

/** One line that belongs to the page: work still running, something that failed, something to know. */
export function Notice({ tone = "neutral", busy = false, title, children, onRetry, action, className = "" }) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`flex flex-wrap items-center gap-x-3 gap-y-3 rounded-2xl border px-4 py-3 text-[14px] leading-6 text-stone-700 ${TONES[tone]} ${className}`}>
      {busy ? <Loader2 size={18} aria-hidden className="shrink-0 animate-spin text-ink" /> : tone !== "neutral" && <TriangleAlert size={18} aria-hidden className={`shrink-0 ${tone === "danger" ? "text-red-700" : "text-amber-700"}`} />}
      <div className="min-w-0 flex-1 basis-48">
        {title && <p className="font-medium text-ink">{title}</p>}
        {children && <p className="[overflow-wrap:anywhere]">{children}</p>}
      </div>
      {onRetry && <button type="button" onClick={onRetry} className="btn-secondary">Try again</button>}
      {action}
    </div>
  );
}
