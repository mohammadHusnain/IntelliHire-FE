import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MoreHorizontal } from "lucide-react";
import useDismiss from "@/hooks/useDismiss";

/** "More": the actions a row or page needs now and then. items: [{ label, icon, onSelect or to, danger, disabled }]; one that is false is left out.
    The list is placed on the screen, not in the table, so a table that scrolls does not cut it. */
export function ActionMenu({ label, items, className = "" }) {
  const [place, setPlace] = useState(null); // where the open list is
  const open = Boolean(place);
  const close = () => setPlace(null);
  const shown = items.filter(Boolean);
  const ref = useDismiss(open, close);
  const button = useRef(null);
  const menuId = useId();
  const choices = () => [...ref.current.querySelectorAll('[role="menuitem"]:not(:disabled)')];

  useEffect(() => {
    if (!open) return undefined;
    ref.current.querySelector('[role="menuitem"]:not(:disabled)')?.focus({ preventScroll: true });
    const leave = () => setPlace(null);
    window.addEventListener("scroll", leave, true);
    window.addEventListener("resize", leave);
    return () => {
      window.removeEventListener("scroll", leave, true);
      window.removeEventListener("resize", leave);
    };
  }, [open, ref]);

  const show = () => {
    const at = button.current.getBoundingClientRect();
    const height = shown.length * (window.innerWidth < 640 ? 44 : 36) + 10;
    const below = at.bottom + 4 + height < window.innerHeight;
    setPlace({ right: Math.max(8, document.documentElement.clientWidth - at.right), top: below ? at.bottom + 4 : Math.max(8, at.top - 4 - height) });
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") button.current.focus();
    if (e.key === "Tab") close();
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
        onClick={open ? close : show}
        className="icon-btn flex h-11 w-11 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 hover:text-ink sm:h-9 sm:w-9"
      >
        <MoreHorizontal size={18} aria-hidden />
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label={label} onKeyDown={onKeyDown} style={place} className="fixed z-50 min-w-[180px] rounded-2xl border border-[var(--line)] bg-white p-1 shadow-float">
          {shown.map(({ label: name, icon: Icon, onSelect, to, danger, disabled }) => {
            const Item = to ? Link : "button";
            return (
              <Item
                key={name}
                {...(to ? { to } : { type: "button", disabled })}
                role="menuitem"
                onClick={() => { button.current.focus({ preventScroll: true }); close(); onSelect?.(); }}
                className={`flex h-11 w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 text-left text-[14px] transition-colors hover:bg-stone-100 focus-visible:!outline-offset-[-2px] disabled:opacity-50 sm:h-9 ${danger ? "text-red-700" : "text-ink"}`}
              >
                {Icon && <Icon size={16} aria-hidden />} {name}
              </Item>
            );
          })}
        </div>
      )}
    </div>
  );
}
