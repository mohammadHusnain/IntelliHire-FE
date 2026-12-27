import { Loader2, Lock, TriangleAlert } from "lucide-react";
import { Card } from "./Card";

/** Nothing here yet: what will appear, and how to make it happen. */
export function EmptyState({ icon: Icon, title, message, action, className = "" }) {
  return (
    <div className={`flex flex-col items-center justify-center rounded-2xl border border-[var(--line)] bg-white px-6 py-12 text-center ${className}`}>
      {Icon && <Icon size={20} aria-hidden className="mb-3 text-stone-400" />}
      <h3 className="text-[16px] font-semibold text-ink">{title}</h3>
      {message && <p className="mt-1 max-w-sm text-[14px] leading-6 text-stone-500">{message}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** What a page shows instead of its content: still loading, failed, or not for this person. An empty list uses EmptyState. */
export function PageState({ kind = "loading", title, message, onRetry, action, className = "" }) {
  if (kind === "loading") {
    return (
      <Card role="status" className={`flex items-center justify-center gap-2 p-16 text-[14px] text-stone-500 ${className}`}>
        <Loader2 size={18} aria-hidden className="animate-spin" /> {title || "Loading…"}
      </Card>
    );
  }
  const Icon = kind === "denied" ? Lock : TriangleAlert;
  return (
    <Card role="alert" className={`flex flex-col items-center px-6 py-12 text-center ${className}`}>
      <Icon size={20} aria-hidden className="mb-3 text-stone-400" />
      <h2 className="text-[16px] font-semibold text-ink">{title || (kind === "denied" ? "You do not have access" : "This did not load")}</h2>
      {message && <p className="mt-1 max-w-sm text-[14px] leading-6 text-stone-500">{message}</p>}
      {(onRetry || action) && <div className="mt-5 flex flex-wrap justify-center gap-2">{onRetry && <button type="button" onClick={onRetry} className="btn-secondary">Try again</button>}{action}</div>}
    </Card>
  );
}
