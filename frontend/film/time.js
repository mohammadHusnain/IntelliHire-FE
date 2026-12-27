/** Everything in the film is worked out from the time alone, so any frame can be drawn on its own. Times are in seconds. */
export const LENGTH = 30;

const clamp = (p) => Math.min(1, Math.max(0, p));
export const linear = (p) => p;
export const out = (p) => 1 - (1 - p) ** 4;
export const pull = (p) => p ** 3;
export const inOut = (p) => (p < 0.5 ? 8 * p ** 4 : 1 - (2 - 2 * p) ** 4 / 2);
export const soft = (p) => (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2);

/** How far along something is, 0 to 1, when it starts at `from` and takes `len`. */
export const run = (t, from, len, curve = out) => curve(clamp((t - from) / len));
export const mix = (a, b, p) => a + (b - a) * p;

/** Comes in from below at `at` and leaves upwards at `end`. */
export function rise(t, at, end = Infinity, far = 44) {
  const [up, off] = [run(t, at, 0.6), run(t, end, 0.3, pull)];
  return { opacity: up * (1 - off), transform: `translateY(${(1 - up) * far - off * far * 0.7}px)` };
}

/** Loudness of a voice between two moments, 0 to 1. */
export const voice = (t, from, to) => {
  const envelope = run(t, from, 0.2, soft) * (1 - run(t, to - 0.25, 0.25, soft));
  return envelope * (0.55 + 0.3 * Math.sin(t * 17) + 0.15 * Math.sin(t * 29 + 1));
};
