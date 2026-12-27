import { Card } from "./Card";
import { PageState } from "./states";

const box = "h-4 w-4 cursor-pointer accent-ink";

/**
 * Table on md+, stacked cards below. Rows are as high as the portal wants them (--row).
 * columns: [{ key, label, className?, cell(row) }]
 * selection: `selected` (keys), `onToggle(key)`, `onToggleAll(on)`; `selectLabel(row)` names a box, `max` is how many may be chosen at once.
 */
export function DataTable({ columns, rows, rowKey, onRowClick, selected, onToggle, onToggleAll, selectLabel, max = Infinity, renderCard, empty, busy }) {
  const selectable = !!onToggle;
  const allOn = selectable && rows.length > 0 && rows.every((r) => selected.includes(rowKey(r)));

  if (busy) return <PageState />;
  if (!rows.length) return empty;

  return (
    <>
      <Card className="hidden overflow-hidden md:block">
        <div className="relative overflow-x-auto">
          <table className="data-table w-full min-w-[680px] text-left text-[14px]">
            <thead className="border-b border-[var(--line)] text-[13px] text-stone-500">
              <tr>
                {selectable && (
                  <th className="w-10 px-4 py-3">
                    {onToggleAll ? <input type="checkbox" checked={allOn} onChange={(e) => onToggleAll(e.target.checked)} aria-label="Select all" className={box} /> : <span className="sr-only">Select</span>}
                  </th>
                )}
                {columns.map((c) => <th key={c.key} className={`px-4 py-3 font-medium ${c.className || ""}`}>{c.label}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {rows.map((row, i) => {
                const key = rowKey(row);
                const on = selectable && selected.includes(key);
                return (
                  <tr key={key} onClick={onRowClick ? () => onRowClick(row) : undefined} className={`h-[var(--row)] ${onRowClick ? "cursor-pointer" : ""} ${on ? "bg-stone-100" : "row-hover"}`}>
                    {selectable && (
                      <td className="px-4 py-2" onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={on} onChange={() => onToggle(key)} disabled={!on && selected.length >= max} aria-label={selectLabel ? selectLabel(row) : `Select row ${i + 1}`} className={box} />
                      </td>
                    )}
                    {columns.map((c) => <td key={c.key} className={`px-4 py-2 align-middle ${c.className || ""}`}>{c.cell(row)}</td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-3 md:hidden">
        {rows.map((row) => <div key={rowKey(row)}>{renderCard(row)}</div>)}
      </div>
    </>
  );
}
