import { CircleAlert, CircleCheck, Info, X } from "lucide-react";

const TONES = {
  success: [CircleCheck, "border-emerald-600/40", "text-emerald-700"],
  info: [Info, "border-[var(--line-strong)]", "text-ink"],
  error: [CircleAlert, "border-red-600/50", "text-red-700"],
};

/** A message above or below a form. Errors are read out at once, the others when the reader is ready. */
export default function AuthNotice({ tone = "info", onDismiss, className = "", children }) {
  const [Icon, border, color] = TONES[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex items-start gap-3 rounded-xl border bg-white p-4 text-[15px] leading-[1.45] text-ink ${border} ${className}`}>
      <Icon size={20} strokeWidth={1.75} aria-hidden className={`mt-px shrink-0 ${color}`} />
      <div className="min-w-0 flex-1">{children}</div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="icon-btn -m-2.5 flex shrink-0 items-center justify-center rounded-full">
          <X size={18} />
        </button>
      )}
    </div>
  );
}
