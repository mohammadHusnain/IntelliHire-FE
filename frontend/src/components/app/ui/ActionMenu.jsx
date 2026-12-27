import { useEffect, useId, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import useDismiss from "@/hooks/useDismiss";

/** "More": the actions a row or page needs now and then. items: [{ label, icon, onSelect, danger, disabled }]. */
export function ActionMenu({ label, items, className = "" }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const button = useRef(null);
  const menuId = useId();
  const choices = () => [...ref.current.querySelectorAll('[role="menuitem"]:not(:disabled)')];

  useEffect(() => {
    if (open) ref.current.querySelector('[role="menuitem"]:not(:disabled)')?.focus();
  }, [open, ref]);

  const onKeyDown = (e) => {
    if (e.key === "Escape") button.current.focus();
    if (e.key === "Tab") setOpen(false);
    const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!move) return;
    e.preventDefault();
    const list = choices();
    list[(list.indexOf(document.activeElement) + move + list.length) % list.length]?.focus();
  };

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
        className="icon-btn flex h-11 w-11 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 hover:text-ink sm:h-9 sm:w-9"
      >
        <MoreHorizontal size={18} aria-hidden />
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label={label} onKeyDown={onKeyDown} className="absolute right-0 top-full z-30 mt-1 min-w-[180px] rounded-2xl border border-[var(--line)] bg-white p-1 shadow-float">
          {items.map(({ label: name, icon: Icon, onSelect, danger, disabled }) => (
            <button
              key={name}
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => { setOpen(false); onSelect(); }}
              className={`flex h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-[14px] transition-colors hover:bg-stone-100 focus-visible:!outline-offset-[-2px] disabled:opacity-50 sm:h-9 ${danger ? "text-red-700" : "text-ink"}`}
            >
              {Icon && <Icon size={16} aria-hidden />} {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
