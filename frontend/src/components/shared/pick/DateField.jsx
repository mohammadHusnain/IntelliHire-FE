import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import Floating from "./Floating";

// Days are counted in UTC here and written as "2026-12-29", so no time zone can move one.
const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const at = (day) => Date.parse(`${day}T00:00:00Z`);
const today = () => { const d = new Date(); return iso(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); };
/** The same day some months on; the 31st becomes the last day of a shorter month. */
const months = (day, by) => {
  const d = new Date(at(day)), first = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + by, 1), f = new Date(first);
  const last = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth() + 1, 0)).getUTCDate();
  return iso(first + (Math.min(d.getUTCDate(), last) - 1) * DAY);
};
const named = (day, how) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...how }).format(at(day));
const WEEK = [["Mon", "Mo"], ["Tue", "Tu"], ["Wed", "We"], ["Thu", "Th"], ["Fri", "Fr"], ["Sat", "Sa"], ["Sun", "Su"]];

function Calendar({ value, min, max, onPick, footer }) {
  const now = today();
  const out = (day) => Boolean((min && day < min) || (max && day > max));
  const [day, setDay] = useState(() => value || (min && now < min ? min : max && now > max ? max : now)); // the one the keyboard is on
  const grid = useRef(null);
  const moved = useRef(true); // opened or moved with a key: the focus follows

  useEffect(() => {
    if (moved.current) grid.current.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
    moved.current = false;
  }, [day]);

  const go = (to, focus = false) => { moved.current = focus; setDay(to); };
  const onKeyDown = (e) => {
    const weekday = (new Date(at(day)).getUTCDay() + 6) % 7;
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday, End: 6 - weekday }[e.key];
    if (by !== undefined) { e.preventDefault(); go(iso(at(day) + by * DAY), true); }
    if (e.key === "PageUp" || e.key === "PageDown") { e.preventDefault(); go(months(day, (e.key === "PageUp" ? -1 : 1) * (e.shiftKey ? 12 : 1)), true); }
  };

  const month = day.slice(0, 7);
  const first = at(`${month}-01`);
  const start = first - ((new Date(first).getUTCDay() + 6) % 7) * DAY;
  const step = "icon-btn flex h-9 w-9 items-center justify-center rounded-lg text-stone-600 hover:bg-stone-100 hover:text-ink";

  return (
    <div className="p-3">
      <div className="flex items-center justify-between pl-2">
        <p aria-live="polite" className="text-[14px] font-semibold text-ink">{named(day, { month: "long", year: "numeric" })}</p>
        <div className="flex">
          <button type="button" aria-label="Previous month" onClick={() => go(months(day, -1))} className={step}><ChevronLeft size={16} aria-hidden /></button>
          <button type="button" aria-label="Next month" onClick={() => go(months(day, 1))} className={step}><ChevronRight size={16} aria-hidden /></button>
        </div>
      </div>
      <div ref={grid} role="grid" aria-label={named(day, { month: "long", year: "numeric" })} onKeyDown={onKeyDown} className="mt-1">
        <div role="row" className="grid grid-cols-7 text-center text-[12px] leading-8 text-stone-500">
          {WEEK.map(([name, short]) => <span key={name} role="columnheader" aria-label={name}>{short}</span>)}
        </div>
        {[0, 1, 2, 3, 4, 5].map((week) => (
          <div key={week} role="row" className="grid grid-cols-7">
            {WEEK.map(([name], i) => {
              const d = iso(start + (week * 7 + i) * DAY), on = d === value;
              return (
                <button
                  key={name}
                  type="button"
                  role="gridcell"
                  aria-label={named(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                  aria-selected={on}
                  aria-current={d === now ? "date" : undefined}
                  aria-disabled={out(d) || undefined}
                  tabIndex={d === day ? 0 : -1}
                  onClick={() => !out(d) && (go(d), onPick(d))}
                  className={`pick-day ${on ? "bg-ink font-medium text-white" : out(d) ? "cursor-not-allowed text-stone-300" : d.startsWith(month) ? "text-ink hover:bg-stone-100" : "text-stone-400 hover:bg-stone-100"} ${d === now && !on ? "font-semibold ring-1 ring-inset ring-[#A8A29E]" : ""}`}
                >
                  {Number(d.slice(8))}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {footer}
    </div>
  );
}

/**
 * A date, or with `time` a date and an hour. It can be typed, as in the browser's own box, or picked from a calendar in
 * the look of the other drop-downs. `future` leaves the days before today out of the calendar. Values are the browser's: "2026-12-29" or "2026-12-29T17:30".
 */
export default function DateField({ id, label, value, onChange, time = false, future = false, min, max, disabled, invalid, autoFocus, className = "" }) {
  const box = useRef(null);
  const [anchor, setAnchor] = useState(null);
  const [day, hour] = (value || "").split("T");
  const leave = () => { setAnchor(null); box.current?.querySelector("button")?.focus({ preventScroll: true }); };
  const quiet = "rounded-lg px-2 py-1.5 text-[13px] font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-ink";
  const now = today(), from = future ? now : min?.slice(0, 10), canToday = !(from && now < from) && !(max && now > max.slice(0, 10));
  const pick = (d) => { onChange(time ? `${d}T${hour || "23:59"}` : d); if (!time) leave(); };

  const onKeyDown = (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); leave(); }
    if (e.key !== "Tab") return;
    const all = [...e.currentTarget.querySelectorAll("button:not([tabindex='-1']), input")];
    const edge = e.shiftKey ? all[0] : all.at(-1);
    e.stopPropagation();
    if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? all.at(-1) : all[0]).focus(); }
  };

  return (
    <span ref={box} className={`relative block ${className}`}>
      <input
        id={id}
        type={time ? "datetime-local" : "date"}
        aria-label={label}
        title={label}
        value={value || ""}
        min={min}
        max={max}
        disabled={disabled}
        autoFocus={autoFocus}
        aria-invalid={invalid ? "true" : undefined}
        data-empty={!value || undefined}
        onChange={(e) => onChange(e.target.value)}
        className="field date-input"
      />
      <button
        type="button"
        aria-label="Open the calendar"
        aria-haspopup="dialog"
        aria-expanded={Boolean(anchor)}
        disabled={disabled}
        onClick={() => setAnchor(anchor ? null : box.current)}
        className="icon-btn absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-ink disabled:pointer-events-none disabled:opacity-50"
      >
        <CalendarDays size={16} aria-hidden />
      </button>
      {anchor && (
        <Floating anchor={anchor} onClose={() => setAnchor(null)} width={292} height={460} role="dialog" aria-label="Choose a date" onKeyDown={onKeyDown} className="pick-calendar">
          <Calendar
            value={day}
            min={from}
            max={max?.slice(0, 10)}
            onPick={pick}
            footer={(
              <div className="mt-2 flex items-center gap-1 border-t border-[var(--line)] pt-2">
                {canToday && <button type="button" onClick={() => pick(now)} className={quiet}>Today</button>}
                {value && <button type="button" onClick={() => { onChange(""); leave(); }} className={quiet}>Clear</button>}
                {time && (
                  <>
                    <input type="time" aria-label="Time" value={hour?.slice(0, 5) || ""} disabled={!day} onChange={(e) => e.target.value && onChange(`${day}T${e.target.value}`)} className="field date-input ml-auto !h-9 !w-[112px] !px-2.5 !text-[14px]" />
                    <button type="button" onClick={leave} className="btn-secondary !h-9 !px-3 !text-[13px]">Done</button>
                  </>
                )}
              </div>
            )}
          />
        </Floating>
      )}
    </span>
  );
}
