/*
 * Liquid shapes, as plain SVG paths: circles, and the neck that joins two of them while they are near.
 * Geometry instead of a blur filter, so an edge stays sharp, can carry a hairline, and costs next to nothing.
 * All parts turn the same way round, so one path can hold many of them and still fill as one body.
 */
const n2 = (v) => Math.round(v * 100) / 100;
const HALF = Math.PI / 2;

export const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
export const mix = (a, b, t) => a + (b - a) * t;
/** 0 before `a`, 1 after `b`, soft at both ends. */
export function smooth(a, b, v) {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

export const circle = (x, y, r) => (r <= 0 ? "" : `M${n2(x - r)} ${n2(y)}a${n2(r)} ${n2(r)} 0 1 0 ${n2(r * 2)} 0a${n2(r)} ${n2(r)} 0 1 0 ${n2(-r * 2)} 0Z`);

/**
 * The neck between two circles. Empty when they are too far apart (`reach`, in radii of the smaller one) or one holds the other.
 */
export function neck([x1, y1, r1], [x2, y2, r2], reach = 3) {
  const d = Math.hypot(x2 - x1, y2 - y1);
  const small = Math.min(r1, r2);
  const gap = d - r1 - r2;
  if (small <= 0 || d <= Math.abs(r1 - r2) || gap >= small * reach) return "";
  // The further apart, the thinner the neck.
  const hold = 0.5 * (1 - clamp(gap / (small * reach)) * 0.86);
  const cut = (a, b) => (gap < 0 ? Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)) : 0);
  const [u1, u2] = [cut(r1, r2), cut(r2, r1)];
  const way = Math.atan2(y2 - y1, x2 - x1);
  const spread = Math.acos(clamp((r1 - r2) / d, -1, 1));
  const a1 = u1 + (spread - u1) * hold;
  const a2 = Math.PI - u2 - (Math.PI - u2 - spread) * hold;
  const at = (x, y, r, angle) => [x + Math.cos(angle) * r, y + Math.sin(angle) * r];
  const [p1, p2, p3, p4] = [at(x1, y1, r1, way + a1), at(x1, y1, r1, way - a1), at(x2, y2, r2, way + a2), at(x2, y2, r2, way - a2)];
  const pull = Math.min(hold * 2.4, Math.hypot(p1[0] - p3[0], p1[1] - p3[1]) / (r1 + r2)) * Math.min(1, (d * 2) / (r1 + r2));
  const h1 = at(...p1, r1 * pull, way + a1 - HALF);
  const h2 = at(...p2, r1 * pull, way - a1 + HALF);
  const h3 = at(...p3, r2 * pull, way + a2 + HALF);
  const h4 = at(...p4, r2 * pull, way - a2 - HALF);
  const s = (p) => `${n2(p[0])} ${n2(p[1])}`;
  return `M${s(p1)}C${s(h1)} ${s(h3)} ${s(p3)}L${s(p4)}C${s(h4)} ${s(h2)} ${s(p2)}Z`;
}

/** A value on a spring. `step` moves it and says whether it is still moving. */
export function spring(value, stiffness, damping) {
  const s = {
    value,
    to: value,
    speed: 0,
    jump(v) { s.value = s.to = v; s.speed = 0; },
    step(dt) {
      for (let left = Math.min(dt, 0.064); left > 0; left -= 0.008) {
        const h = Math.min(left, 0.008);
        s.speed += (stiffness * (s.to - s.value) - damping * s.speed) * h;
        s.value += s.speed * h;
      }
      if (Math.abs(s.to - s.value) > 0.02 || Math.abs(s.speed) > 0.4) return true;
      s.jump(s.to);
      return false;
    },
  };
  return s;
}

export const prefersStill = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/**
 * Runs `frame(seconds since the last one)` on every screen refresh while it returns true.
 * The returned `wake` starts it again; `wake.stop` ends it for good.
 */
export function ticker(frame) {
  let id = 0;
  let last = 0;
  let over = false;
  const tick = (now) => {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
    last = now;
    id = 0;
    if (frame(dt) && !over) id = requestAnimationFrame(tick);
    else last = 0;
  };
  const wake = () => { if (!over) id ||= requestAnimationFrame(tick); };
  wake.stop = () => { over = true; cancelAnimationFrame(id); };
  return wake;
}

/** A drop that runs after a point: its head is quick, its tail is slow, and a neck holds them together. */
export function runningDrop(path, r) {
  const head = [spring(0, 420, 36), spring(0, 420, 36)];
  const tail = [spring(0, 130, 21), spring(0, 130, 21)];
  let placed = false;
  const draw = () => {
    const [hx, hy, tx, ty] = [...head, ...tail].map((s) => s.value);
    const stretch = clamp(Math.hypot(hx - tx, hy - ty) / (r * 14));
    // What the tail holds is missing from the head.
    const beads = [[hx, hy, r * (1 - 0.22 * stretch)], [mix(hx, tx, 0.42), mix(hy, ty, 0.42), r * (1 - 0.62 * stretch)], [tx, ty, r * (1 - 0.5 * stretch)]];
    path.setAttribute("d", beads.map((b) => circle(...b)).join("") + neck(beads[0], beads[1], 9) + neck(beads[1], beads[2], 9));
  };
  const wake = ticker((dt) => {
    const moving = [...head, ...tail].map((s) => s.step(dt)).some(Boolean);
    draw();
    return moving;
  });
  return {
    to(x, y, jump = false) {
      [head, tail].forEach((bead) => [x, y].forEach((v, i) => (jump || !placed || prefersStill() ? bead[i].jump(v) : (bead[i].to = v))));
      placed = true;
      draw();
      wake();
    },
    stop: wake.stop,
  };
}
