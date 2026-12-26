import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";

const useEscape = (onClose) => useEffect(() => {
  const onKey = (e) => e.key === "Escape" && onClose();
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}, [onClose]);

/** Right-hand detail panel. */
export function Drawer({ title, subtitle, onClose, footer, children, accent }) {
  useEscape(onClose);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[110]" role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : "Details"}>
      <button type="button" aria-label="Close" onClick={onClose} className="animate-backdrop-in absolute inset-0 bg-ink/40" />
      <aside className="animate-panel-in absolute inset-y-0 right-0 flex w-full max-w-[480px] flex-col bg-white shadow-float">
        <header className="flex shrink-0 items-start gap-3 border-b border-[var(--line)] p-5">
          {accent}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[20px] font-semibold leading-7 text-ink">{title}</h2>
            {subtitle && <p className="truncate text-[13px] text-stone-500">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="icon-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 hover:text-ink">
            <X size={18} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <div className="shrink-0 border-t border-[var(--line)] p-4">{footer}</div>}
      </aside>
    </div>,
    document.body,
  );
}

/** Centred dialog with an optional required reason. */
export function ActionDialog({ title, message, confirmLabel, tone = "primary", requireReason, onConfirm, onClose, busy }) {
  const [reason, setReason] = useState("");
  const titleId = useId();
  const tooShort = requireReason && reason.trim().length < 10;
  useEscape(onClose);

  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button type="button" aria-label="Close" onClick={onClose} className="animate-backdrop-in absolute inset-0 bg-ink/40" />
      <div className="animate-modal-in relative w-full max-w-[460px] rounded-3xl bg-white p-6 shadow-float">
        <h2 id={titleId} className="text-[20px] font-semibold leading-7 text-ink">{title}</h2>
        {message && <p className="mt-2 text-[14px] leading-6 text-stone-600">{message}</p>}
        {requireReason && (
          <div className="mt-5">
            <label htmlFor="action-reason" className="mb-2 block text-[13px] font-medium text-ink">
              Reason <span className="font-normal text-stone-500">(recorded in the audit log)</span>
            </label>
            <textarea
              id="action-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="At least 10 characters, e.g. duplicate account reported by the owner"
              className="field !h-auto resize-none py-3 leading-relaxed"
              autoFocus
            />
            <p className={`mt-1 text-[12px] tabular-nums ${tooShort && reason ? "text-amber-700" : "text-stone-500"}`}>{reason.trim().length}/10</p>
          </div>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
          <button type="button" disabled={tooShort || busy} onClick={() => onConfirm(reason.trim())} className={tone === "danger" ? "btn-danger" : "btn-primary"}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : null}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** A name and its value, in a drawer. */
export function Field({ label, children }) {
  return (
    <div className="border-b border-[var(--line)] py-3 last:border-0">
      <p className="text-[13px] text-stone-500">{label}</p>
      <div className="mt-0.5 text-[14px] text-ink">{children || <span className="text-stone-500">Not provided</span>}</div>
    </div>
  );
}
