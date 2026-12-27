import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Loader2 } from "lucide-react";

/**
 * An in-app replacement for `window.confirm`: same yes/no shape, but styled like the rest of the
 * app instead of the browser's own dialog. `danger` renders a red confirm button for a destructive
 * action (delete, cancel).
 *
 * `open` is the only thing a caller needs to manage; render it unconditionally and gate it with `open`.
 */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  busy = false,
  onConfirm,
  onClose,
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4" role="alertdialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" onClick={() => !busy && onClose()} className="animate-backdrop-in absolute inset-0 bg-ink/40" />
      <div className="animate-modal-in relative w-full max-w-[420px] rounded-3xl bg-white p-6 shadow-float">
        <h2 className="text-[20px] font-semibold leading-7 text-ink">{title}</h2>
        {message && <p className="mt-2 text-[14px] leading-6 text-stone-600">{message}</p>}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={busy} className="btn-secondary">{cancelLabel}</button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={danger ? "btn-danger" : "btn-primary"}
          >
            {busy && <Loader2 size={16} className="animate-spin" />} {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
