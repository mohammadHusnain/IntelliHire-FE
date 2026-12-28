// A company's two colours -> every colour of its workspace, always readable. styles/portal.css holds the values this replaces.

export const DEFAULT_COLORS = { primaryColor: "#FF5A1F", secondaryColor: "#FFFFFF" };

const WHITE = [255, 255, 255];
const INK = [13, 13, 13];
const BLACK = [0, 0, 0];

/** What a person typed -> "#RRGGBB", or null. Three digits count only once they are done typing (`short`). */
export function parseHex(text, { short = false } = {}) {
  const digits = (text || "").trim().replace(/^#/, "").toUpperCase();
  if (/^[0-9A-F]{6}$/.test(digits)) return `#${digits}`;
  return short && /^[0-9A-F]{3}$/.test(digits) ? `#${[...digits].map((d) => d + d).join("")}` : null;
}

const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (from, to, share) => from.map((v, i) => Math.round(v + (to[i] - v) * share));
const css = (rgb) => `rgb(${rgb.join(" ")})`;

function luminance(rgb) {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 1 (the same) to 21 (black on white). Small words need 4.5, marks and bars 3. */
export function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** White or our black, whichever reads better. A few middle colours need the deepest black. */
function wordsOn(ground) {
  const best = contrast(ground, WHITE) >= contrast(ground, INK) ? WHITE : INK;
  return contrast(ground, best) >= 4.5 ? best : BLACK;
}

/** `color`, moved towards black only as far as it takes to be seen on `ground`. */
function darkenedFor(color, ground, ratio) {
  let share = 0;
  let next = color;
  while (contrast(next, ground) < ratio && share < 1) next = mix(color, INK, (share += 0.04));
  return next;
}

/** `strong` words on `ground`, faded to `share` unless that makes them hard to read. */
function faded(ground, strong, share) {
  let next = mix(ground, strong, share);
  while (contrast(next, ground) < 4.5 && share < 1) next = mix(ground, strong, (share = Math.min(1, share + 0.04)));
  return next;
}

function primaryVars(hex) {
  const color = rgbOf(hex);
  const words = wordsOn(color);
  const soft = mix(WHITE, color, 0.1);
  // Under the pointer the button moves away from the colour of its words, so they never get harder to read.
  const hover = mix(color, words === WHITE ? INK : WHITE, 0.12);
  return {
    "--orange": hex,
    "--orange-hover": css(hover),
    "--orange-light": css(soft),
    "--on-brand": css(words),
    "--brand-rgb": darkenedFor(color, WHITE, 3).join(" "), // bars, dots and borders on white
    "--brand-hover-rgb": hover.join(" "),
    "--brand-soft-rgb": soft.join(" "),
    "--brand-text-rgb": darkenedFor(color, soft, 4.5).join(" "),
  };
}

function secondaryVars(hex, primary) {
  const side = rgbOf(hex);
  const strong = wordsOn(side);
  // A lit row moves towards its words, or away from them where that would make them hard to read.
  const lit = contrast(mix(side, strong, 0.24), strong) >= 4.5 ? strong : strong === WHITE ? INK : WHITE;
  const active = mix(side, lit, 0.16);
  const isGrey = Math.max(...side) - Math.min(...side) < 24;
  // Dark buttons, ticked boxes and bars sit on white with white words on them. A pale grey says nothing there: they stay black.
  const deep = isGrey && contrast(side, WHITE) < 4.5 ? INK : darkenedFor(side, WHITE, 4.5);
  const mark = rgbOf(primary);
  return {
    "--side": hex,
    "--side-line": css(mix(side, strong, 0.14)),
    "--side-text": css(faded(side, strong, 0.86)),
    "--side-quiet": css(faded(side, strong, 0.68)),
    "--side-strong": css(strong),
    "--side-hover": css(mix(side, lit, 0.08)),
    "--side-active": css(active),
    "--side-chip": css(mix(side, lit, 0.24)), // the first letters of a name, in a circle
    "--side-chip-text": css(strong),
    "--side-mark": contrast(mark, active) >= 2 ? primary : css(strong),
    "--deep-rgb": deep.join(" "),
    "--deep-hover-rgb": mix(deep, luminance(deep) < 0.02 ? WHITE : INK, 0.12).join(" "),
  };
}

/** Each colour works alone: the one that is not chosen keeps the IntelliHire look. */
export function themeOf({ primaryColor, secondaryColor } = {}) {
  const primary = parseHex(primaryColor);
  const secondary = parseHex(secondaryColor);
  return {
    vars: { ...(primary && primaryVars(primary)), ...(secondary && secondaryVars(secondary, primary || DEFAULT_COLORS.primaryColor)) },
    darkSide: Boolean(secondary) && wordsOn(rgbOf(secondary)) === WHITE,
    hasSecondary: Boolean(secondary),
  };
}
