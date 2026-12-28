// What the drop-downs share: an option is a word or { value, label, hint, tone, icon, group, disabled }.
export const asOption = (o) => (typeof o === "object" ? o : { value: o, label: String(o) });

export const matching = (options, query) => {
  const q = query.trim().toLowerCase();
  return q ? options.filter((o) => `${o.label} ${o.hint || ""} ${o.group || ""}`.toLowerCase().includes(q)) : options;
};

/** The next option from `at` in steps of `by` that can be picked; it stops at the ends. */
export function next(options, at, by) {
  const way = Math.sign(by) || 1;
  let i = Math.max(0, Math.min(options.length - 1, at + by));
  while (options[i]?.disabled) i += way;
  return options[i] ? i : at;
}

/** Where a key takes the reader in an open list, or null when the key does something else. */
export function keyMove(key, options, at) {
  if (key === "ArrowDown") return next(options, at, 1);
  if (key === "ArrowUp") return at < 0 ? next(options, options.length, -1) : next(options, at, -1);
  if (key === "PageDown") return next(options, at, 8);
  if (key === "PageUp") return next(options, at, -8);
  return null;
}
