import { Fragment, useLayoutEffect, useRef } from "react";
import { Check } from "lucide-react";

const DOT = { neutral: "bg-stone-400", brand: "bg-brand", success: "bg-emerald-600", warning: "bg-amber-500", danger: "bg-red-600" };

export const Dot = ({ tone }) => <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${DOT[tone] || DOT.neutral}`} />;

/** The rows of an open drop-down. `active` is the row the keyboard or the pointer is on. */
export default function OptionList({ id, label, options, active, value, onPoint, onPick, empty = "Nothing to choose from." }) {
  const list = useRef(null);

  // The row in question is always in sight; only this list scrolls, never the page behind it.
  useLayoutEffect(() => {
    const el = list.current, row = el.querySelector("[data-active]");
    if (!row) return;
    if (row.offsetTop < el.scrollTop + 4) el.scrollTop = row.offsetTop - 28;
    else if (row.offsetTop + row.offsetHeight > el.scrollTop + el.clientHeight - 4) el.scrollTop = row.offsetTop + row.offsetHeight - el.clientHeight + 4;
  }, [active, options]);

  return (
    <div ref={list} id={id} role="listbox" aria-label={label} className="pick-list">
      {options.length === 0 && <p className="px-3 py-5 text-center text-[13px] leading-5 text-stone-500">{empty}</p>}
      {options.map((o, i) => {
        const on = o.value === value;
        const Icon = o.icon;
        return (
          <Fragment key={`${o.group || ""}${o.value}`}>
            {o.group && o.group !== options[i - 1]?.group && <p className="pick-group">{o.group}</p>}
            <div
              id={`${id}-${i}`}
              role="option"
              aria-selected={on}
              aria-disabled={o.disabled || undefined}
              data-value={o.value}
              data-active={i === active || undefined}
              onPointerMove={() => i !== active && !o.disabled && onPoint(i)}
              onMouseDown={(e) => e.preventDefault()} // the focus stays where it is
              onClick={() => !o.disabled && onPick(o)}
              className="pick-option"
            >
              {o.tone && <Dot tone={o.tone} />}
              {Icon && <Icon size={16} aria-hidden className="shrink-0 text-stone-500" />}
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {o.label}
                {o.hint && <span className="block text-[13px] font-normal leading-[18px] text-stone-500">{o.hint}</span>}
              </span>
              <Check size={16} aria-hidden className={`shrink-0 ${on ? "" : "invisible"}`} />
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}
