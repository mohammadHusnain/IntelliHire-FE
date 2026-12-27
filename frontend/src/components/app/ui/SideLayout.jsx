/** The work on the left, a panel that stays in view on the right. On a narrow screen the panel joins the page (`first`: above the work)
    and `bar`, the page's main button, stays at the bottom of the screen. `long`: a panel taller than the window scrolls with the page. */
export function SideLayout({ side, bar, first = false, long = false, children }) {
  return (
    <div className={`side-layout ${long ? "side-long" : ""}`}>
      <div className="min-w-0 space-y-6">{children}</div>
      <aside>
        <div className={`min-w-0 space-y-6 ${first ? "side-first" : ""}`}>{side}</div>
        {bar && <div className="action-bar">{bar}</div>}
      </aside>
    </div>
  );
}

/** Names and values, one under the other. items: [[name, value]]; one without a value is left out. */
export function FactList({ items, className = "" }) {
  return (
    <dl className={`divide-y divide-[var(--line)] text-[14px] leading-5 ${className}`}>
      {items.filter(([, value]) => value != null && value !== false && value !== "").map(([name, value]) => (
        <div key={name} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
          <dt className="shrink-0 text-stone-500">{name}</dt>
          <dd className="min-w-0 text-right font-medium text-ink [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
