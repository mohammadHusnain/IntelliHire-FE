import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";

const CONTROLS = "a[href], button:not(:disabled):not([tabindex='-1']), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex='0']";

/**
 * The keyboard in a pop-up: it starts inside, Tab goes round in it, Escape closes it, and afterwards the focus is back
 * on what opened it. Of two pop-ups on top of each other only the upper one listens. Returns the ref for its outer box.
 */
function useModal(onClose) {
  const box = useRef(null);
  const [opener] = useState(() => document.activeElement);

  useEffect(() => {
    const el = box.current;
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    return () => { setTimeout(() => { if (!el.isConnected && opener?.isConnected) opener.focus({ preventScroll: true }); }); };
  }, [opener]);

  useEffect(() => {
    const onKey = (e) => {
      const el = box.current;
      if (el !== [...document.querySelectorAll("[aria-modal=true]")].at(-1)) return;
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab") return;
      const controls = [...el.querySelectorAll(CONTROLS)];
      const edge = e.shiftKey ? controls[0] : controls.at(-1);
      const outside = document.activeElement === el || !el.contains(document.activeElement);
      if (document.activeElement !== edge && !(outside && e.shiftKey)) return;
      e.preventDefault();
      (e.shiftKey ? controls.at(-1) : controls[0])?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return box;
}

/** Right-hand detail panel. */
export function Drawer({ title, subtitle, onClose, footer, children, accent }) {
  const box = useModal(onClose);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  return createPortal(
    <div ref={box} tabIndex={-1} className="fixed inset-0 z-[110] !outline-none" role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : "Details"}>
      <button type="button" tabIndex={-1} aria-label="Close" onClick={onClose} className="animate-backdrop-in absolute inset-0 bg-ink/40" />
      <aside className="animate-panel-in absolute inset-y-0 right-0 flex w-full max-w-[480px] flex-col bg-white shadow-float">
        <header className="flex shrink-0 items-start gap-3 border-b border-[var(--line)] p-5">
          {accent}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[20px] font-semibold leading-7 text-ink">{title}</h2>
            {subtitle && <p className="truncate text-[13px] text-stone-500">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="btn-icon">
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

/** A question in the middle of the screen. With `onSubmit` it is a form. `busy`: something is being saved, so it can't be closed. */
export function Dialog({ title, busy = false, onClose, onSubmit, actions, children }) {
  const titleId = useId();
  const close = () => !busy && onClose();
  const box = useModal(close);
  const Box = onSubmit ? "form" : "div";
  return createPortal(
    <div ref={box} tabIndex={-1} className="fixed inset-0 z-[150] flex items-center justify-center p-4 !outline-none" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button type="button" tabIndex={-1} aria-label="Close" onClick={close} className="animate-backdrop-in absolute inset-0 bg-ink/40" />
      <Box {...(onSubmit ? { onSubmit, noValidate: true } : {})} className="animate-modal-in relative max-h-[calc(100dvh-32px)] w-full max-w-[480px] overflow-y-auto rounded-3xl bg-white p-6 shadow-float">
        <h2 id={titleId} className="text-[20px] font-semibold leading-7 text-ink [overflow-wrap:anywhere]">{title}</h2>
        {children}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={busy} className="btn-secondary">Cancel</button>
          {actions}
        </div>
      </Box>
    </div>,
    document.body,
  );
}

/** Asks before something is done, with an optional required reason. */
export function ActionDialog({ title, message, confirmLabel, tone = "primary", requireReason, onConfirm, onClose, busy }) {
  const [reason, setReason] = useState("");
  const tooShort = requireReason && reason.trim().length < 10;
  return (
    <Dialog
      title={title}
      onClose={onClose}
      actions={(
        <button type="button" disabled={tooShort || busy} onClick={() => onConfirm(reason.trim())} className={tone === "danger" ? "btn-danger" : "btn-primary"}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : null}
          {confirmLabel}
        </button>
      )}
    >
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
    </Dialog>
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
