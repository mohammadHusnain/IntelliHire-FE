/** Round axis steps that fit the values: [lowest, …, highest]. Scores that move between 51 and 74 get 50 to 75, not 0 to 100. */
export function axisTicks(values, max = Infinity) {
  const low = Math.min(...values), high = Math.max(...values);
  const span = Math.max(high - low, (Number.isFinite(max) ? max : Math.max(high, 1)) / 5);
  const raw = span / 4, power = 10 ** Math.floor(Math.log10(raw));
  const whole = values.every(Number.isInteger);
  let step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= raw);
  if (whole) step = Math.max(1, Math.ceil(step));
  let from = Math.max(0, Math.floor(low / step)), to = Math.ceil(high / step);
  while (to - from < 2) if ((to + 1) * step <= max) to += 1; else if (from > 0) from -= 1; else break;
  return Array.from({ length: to - from + 1 }, (_, i) => +Math.min(max, (from + i) * step).toFixed(6)).filter((t, i, all) => t !== all[i - 1]);
}

/** Which points get a label under the axis: the first, the last, and a few evenly between them. */
export function labelledPoints(count, most = 5) {
  if (count <= most) return Array.from({ length: count }, (_, i) => i);
  return [...new Set(Array.from({ length: most }, (_, i) => Math.round((i * (count - 1)) / (most - 1))))];
}
