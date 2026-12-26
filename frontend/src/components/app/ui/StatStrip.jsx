/** The numbers of a page in one row (two by two on a phone). Holds StatTile. */
export function StatStrip({ children, className = "" }) {
  return <div className={`stat-strip ${className}`}>{children}</div>;
}

/** One number. Without a value it is left out, not shown as an empty box. */
export function StatTile({ label, value, suffix = "", delta, hint }) {
  if (value == null || value === "") return null;
  return (
    <div className="px-5 py-4">
      <p className="text-[13px] text-stone-500">{label}</p>
      <p className="mt-1 text-[28px] font-semibold leading-9 tracking-[-0.015em] text-ink [overflow-wrap:anywhere]">
        {typeof value === "number" ? Math.round(value) : value}
        {suffix && <span className="ml-0.5 text-[14px] font-medium tracking-normal text-stone-500">{suffix}</span>}
      </p>
      {(delta != null || hint) && (
        <p className="mt-1 text-[12px] leading-4 text-stone-500">
          {delta != null && <span className={`font-semibold ${delta > 0 ? "text-emerald-700" : delta < 0 ? "text-red-700" : "text-stone-600"}`}>{delta > 0 ? "+" : ""}{delta} </span>}
          {hint}
        </p>
      )}
    </div>
  );
}
