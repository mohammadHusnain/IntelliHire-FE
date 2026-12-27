import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CornerDownLeft, Search } from "lucide-react";

/** items: [{ id, group, label, icon, hint?, keywords?, run }] */
export default function CommandPalette({ items: allItems, onClose, placeholder = "Search or jump to…" }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter((i) => `${i.label} ${i.group} ${i.keywords || ""}`.toLowerCase().includes(q));
  }, [query, allItems]);

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const run = (item) => {
    if (!item) return;
    item.run();
    onClose();
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(items.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(items[active]);
    } else if (e.key === "Escape") onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Command menu">
      <button type="button" aria-label="Close" onClick={onClose} className="animate-backdrop-in absolute inset-0 bg-ink/40" />
      <div className="animate-modal-in relative w-full max-w-[580px] overflow-hidden rounded-3xl bg-white shadow-float">
        <div className="flex items-center gap-3 border-b border-[var(--line)] px-4">
          <Search size={18} className="shrink-0 text-stone-500" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActive(0); }}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            className="h-14 min-w-0 flex-1 bg-transparent text-[16px] text-ink !shadow-none !outline-none placeholder:text-stone-400"
            aria-controls="cmd-list"
          />
          <kbd className="hidden font-sans text-[12px] text-stone-500 sm:block">Esc</kbd>
        </div>
        <ul id="cmd-list" ref={listRef} role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {items.length === 0 && <li className="px-3 py-10 text-center text-[14px] text-stone-500">No results for &ldquo;{query}&rdquo;</li>}
          {items.map((item, i) => {
            const Icon = item.icon;
            const header = i === 0 || items[i - 1].group !== item.group;
            return (
              <li key={item.id}>
                {header && <p className="px-3 pb-1 pt-3 text-[12px] font-medium leading-5 text-stone-500">{item.group}</p>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  data-index={i}
                  onMouseMove={() => setActive(i)}
                  onClick={() => run(item)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] ${i === active ? "bg-stone-100 text-ink" : "text-stone-700"}`}
                >
                  <Icon size={18} aria-hidden="true" className="shrink-0 text-stone-500" />
                  <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
                  {item.hint && <span className="shrink-0 text-[13px] text-stone-500">{item.hint}</span>}
                  {i === active && <CornerDownLeft size={16} aria-hidden="true" className="text-stone-500" />}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center gap-4 border-t border-[var(--line)] px-4 py-3 text-[12px] text-stone-500">
          <span><kbd className="font-sans font-medium text-ink">↑↓</kbd> navigate</span>
          <span><kbd className="font-sans font-medium text-ink">Enter</kbd> open</span>
          <span className="ml-auto hidden sm:inline"><kbd className="font-sans font-medium text-ink">Ctrl K</kbd> opens this anywhere</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
