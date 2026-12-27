import { circle, clamp, mix, neck, prefersStill, smooth, spring, ticker } from "@/lib/liquid";

/*
 * One sentence told by points of light: a CV, a voice, a tick. Between two pictures every point is pulled into the orange dot of our
 * name, which swells, and then oozes out of it into the next one. The mouse parts the points like sand.
 *
 * Drawn on an ordinary canvas: a few thousand small squares are cheap, and it works on every phone.
 */
export const PICTURES = ["cv", "voice", "hire"];
const HOLD = 3.4; // seconds a picture stands
const GATHER = 0.95;
const OOZE = 1.5;
const LOBES = 6;

/** The same numbers every time, so a picture never flickers between two drawings. */
function dice(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const TURN = 0.2; // the sheet leans to the right
const lean = (x, y) => [x * Math.cos(TURN) - y * Math.sin(TURN), x * Math.sin(TURN) + y * Math.cos(TURN)];

/** A point on the edge of a rounded sheet, `t` from 0 to 1 all the way round. */
function onSheet(t, w, h, r) {
  const sides = [w - 2 * r, h - 2 * r, w - 2 * r, h - 2 * r];
  const arc = (Math.PI / 2) * r;
  let left = t * (sides.reduce((a, b) => a + b) + 4 * arc);
  const corners = [[w / 2 - r, -h / 2 + r], [w / 2 - r, h / 2 - r], [-w / 2 + r, h / 2 - r], [-w / 2 + r, -h / 2 + r]];
  for (let n = 0; n < 4; n++) {
    const a = (n - 1) * (Math.PI / 2); // the way out of this side
    const [cx, cy] = corners[n];
    const [ox, oy] = [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    if (left < sides[n]) return [ox + Math.sin(a) * (sides[n] - left), oy - Math.cos(a) * (sides[n] - left)];
    left -= sides[n];
    if (left < arc) return [cx + Math.cos(a + left / r) * r, cy + Math.sin(a + left / r) * r];
    left -= arc;
  }
  return [0, -h / 2];
}

const ROWS = [[0.28, 1.12], [0.44, 0.94], [0.6, 1.04], [0.86, 0.46], [1.02, 1.12], [1.18, 0.8]];
const BARS = 25;

// Each picture places point `u` (0 to 1): x, y, z, and whether it is orange. The space is 2 wide and 2.2 high.
const PLACE = {
  cv(u, roll) {
    const z = (roll() - 0.5) * 0.04;
    if (u < 0.3) {
      const [x, y] = onSheet(u / 0.3, 1.5, 2.06, 0.11);
      return [...lean(x + (roll() - 0.5) * 0.014, y + (roll() - 0.5) * 0.014), z, 0];
    }
    if (u < 0.45) {
      const a = roll() * Math.PI * 2;
      const r = 0.2 * (u < 0.4 ? 1 : Math.sqrt(roll()));
      return [...lean(-0.42 + Math.cos(a) * r, -0.66 + Math.sin(a) * r), z, 1];
    }
    if (u < 0.55) {
      const second = roll() < 0.38;
      return [...lean(-0.1 + roll() * (second ? 0.4 : 0.62), (second ? -0.58 : -0.74) + (roll() - 0.5) * 0.035), z, 0];
    }
    const total = ROWS.reduce((sum, [, w]) => sum + w, 0);
    let at = ((u - 0.55) / 0.45) * total;
    const row = ROWS.find(([, w]) => (at -= w) < 0) ?? ROWS[5];
    return [...lean(-0.58 + roll() * row[1], -0.5 + row[0] + (roll() - 0.5) * 0.035), z, 0];
  },
  voice(u, roll) {
    const bar = Math.floor(u * BARS);
    const from = Math.abs(bar - (BARS - 1) / 2) / (BARS / 2);
    const tall = (1 - from * from * 0.86) * (0.42 + 0.58 * Math.abs(Math.sin(bar * 1.9 + 0.6))) * 0.92;
    return [((bar + 0.5) / BARS - 0.5) * 2.1 + (roll() - 0.5) * 0.034, (roll() - 0.5) * 2 * tall, (roll() - 0.5) * 0.05, from < 0.3 ? 1 : 0];
  },
  hire(u, roll) {
    if (u < 0.42) {
      const a = roll() * Math.PI * 2;
      const r = 0.94 + (roll() - 0.5) * 0.035;
      return [Math.cos(a) * r, Math.sin(a) * r, (roll() - 0.5) * 0.05, 0];
    }
    const t = (u - 0.42) / 0.58;
    const [ax, ay, bx, by, k] = t < 0.34 ? [-0.42, 0.03, -0.1, 0.35, t / 0.34] : [-0.1, 0.35, 0.47, -0.33, (t - 0.34) / 0.66];
    const [dx, dy] = [bx - ax, by - ay];
    const side = (roll() - 0.5) * 0.17;
    const long = Math.hypot(dx, dy);
    return [mix(ax, bx, k) - (dy / long) * side, mix(ay, by, k) + (dx / long) * side, (roll() - 0.5) * 0.08, 1];
  },
};

/** `count` points of a picture, as flat numbers: x, y, z, orange. */
export function pointsOf(picture, count) {
  const roll = dice(7 + PICTURES.indexOf(picture) * 101);
  const all = new Float32Array(count * 4);
  for (let n = 0; n < count; n++) all.set(PLACE[picture]((n + 0.5) / count, roll), n * 4);
  return all;
}

/** `onPicture(n)` tells which picture stands or is on its way. */
export default function mountDust(canvas, { onPicture }) {
  const paper = canvas.getContext?.("2d");
  if (!paper) return { play() {}, steer() {}, destroy() {} };
  const orange = getComputedStyle(canvas).getPropertyValue("--orange") || "#FF5A1F";
  const still = prefersStill();
  const count = window.matchMedia?.("(min-width: 1024px)").matches ? 2400 : 1300;
  const pictures = PICTURES.map((p) => pointsOf(p, count));
  // When each point leaves and arrives, and the small detour it makes.
  const roll = dice(3);
  const order = Float32Array.from({ length: count }, roll);
  const curl = Float32Array.from({ length: count }, () => (roll() - 0.5) * 1.7);
  const push = new Float32Array(count * 4); // how far the mouse has moved it, and how fast it is going
  const turn = [spring(0, 40, 12), spring(0, 40, 12)];
  let mouse = null;
  let [w, h, unit, dpr] = [0, 0, 0, 1];
  let playing = false;
  let clock = 0;
  // `from` is null at the very start: everything is still in the dot.
  const act = { from: null, to: 0, t: 0, wait: 0, wish: null };

  function measure() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    [w, h] = [canvas.clientWidth, canvas.clientHeight];
    [canvas.width, canvas.height] = [w * dpr, h * dpr];
    unit = Math.min(w / 2.5, h / 2.45);
  }

  function next(dt) {
    if (act.from === act.to) {
      act.wait += dt;
      const goal = act.wish ?? (act.wait > HOLD ? (act.to + 1) % PICTURES.length : act.to);
      if (goal !== act.to) {
        Object.assign(act, { from: act.to, to: goal, t: 0 });
      }
      return;
    }
    if (act.from !== null && act.t < GATHER && act.t + dt >= GATHER) onPicture(act.to);
    act.t += dt;
    if (act.t > (act.from === null ? 0 : GATHER) + OOZE) Object.assign(act, { from: act.to, wait: 0 });
  }

  function paint(dt) {
    paper.setTransform(dpr, 0, 0, dpr, 0, 0);
    paper.clearRect(0, 0, w, h);
    const [mx, my] = [w / 2, h / 2];
    const yaw = (still ? 0 : Math.sin(clock * 0.5) * 0.2) + turn[0].value;
    const pitch = turn[1].value;
    const [cosY, sinY, cosX, sinX] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const gather = act.from === null ? 0 : GATHER;
    const resting = act.from === act.to;
    const inward = !resting && act.t < gather;
    const k = resting ? 1 : inward ? act.t / gather : (act.t - gather) / OOZE;
    const picture = inward ? act.from : act.to;
    const points = pictures[picture];
    const speaking = picture === 1 && !still;
    const [white, hot] = [new Path2D(), new Path2D()];
    let held = 0;

    for (let n = 0; n < count; n++) {
      const i = n * 4;
      let [x, y, z] = [points[i], points[i + 1], points[i + 2]];
      if (speaking) y *= 0.62 + 0.38 * Math.sin(clock * 6.2 + Math.round((x / 2.1 + 0.5) * BARS) * 1.35);
      if (!resting) {
        const far = Math.hypot(x, y) / 1.3;
        // 1 at its place in the picture, 0 inside the dot.
        const free = inward ? 1 - smooth(far * 0.2 + order[n] * 0.2, 0.6 + order[n] * 0.4, k) : 1 - (1 - clamp((k - (1 - far) * 0.16 - order[n] * 0.24) / 0.6)) ** 3;
        if (free <= 0.002) { held += 1; continue; }
        const bow = Math.sin(free * Math.PI) * curl[n] * 0.4;
        [x, y, z] = [x * free - y * bow, y * free + x * bow, z * free + bow * 0.5];
      }
      const [x1, z1] = [x * cosY + z * sinY, z * cosY - x * sinY];
      const [y2, z2] = [y * cosX - z1 * sinX, z1 * cosX + y * sinX];
      const near = 3.4 / (3.4 - z2);
      let [px, py] = [mx + x1 * unit * near, my + y2 * unit * near];

      // The mouse parts them; a spring brings each one back.
      if (mouse || push[i] || push[i + 1]) {
        if (mouse) {
          const [dx, dy] = [px + push[i] - mouse[0], py + push[i + 1] - mouse[1]];
          const d = Math.hypot(dx, dy) || 1;
          if (d < 84) {
            const force = (1 - d / 84) ** 2 * 5200 * dt;
            push[i + 2] += (dx / d) * force;
            push[i + 3] += (dy / d) * force;
          }
        }
        push[i + 2] += (-70 * push[i] - 9 * push[i + 2]) * dt;
        push[i + 3] += (-70 * push[i + 1] - 9 * push[i + 3]) * dt;
        push[i] += push[i + 2] * dt;
        push[i + 1] += push[i + 3] * dt;
        if (Math.abs(push[i]) + Math.abs(push[i + 1]) + Math.abs(push[i + 2]) + Math.abs(push[i + 3]) < 0.2) push.fill(0, i, i + 4);
        px += push[i];
        py += push[i + 1];
      }
      const size = (points[i + 3] ? 2 : 1.7) * near;
      (points[i + 3] ? hot : white).rect(px, py, size, size);
    }
    paper.fillStyle = "rgb(255 255 255 / 0.62)";
    paper.fill(white);
    paper.fillStyle = orange;
    paper.fill(hot);

    if (resting) return;
    // The dot holds what is not in the picture. While it lets go, it bulges to all sides.
    const full = unit * 0.17;
    const r = full * Math.sqrt(held / count) * (inward ? 1 : 1 + 0.2 * Math.sin(k * 14) * Math.exp(-k * 5));
    const body = [circle(mx, my, r)];
    if (!inward && k < 0.62) {
      for (let n = 0; n < LOBES; n++) {
        const a = (n / LOBES) * Math.PI * 2 + 0.5 + curl[n] * 0.4;
        const go = smooth(0, 0.5 + order[n] * 0.12, k);
        const lobe = [mx + Math.cos(a) * full * 2.7 * go, my + Math.sin(a) * full * 2.7 * go, full * 0.42 * (1 - smooth(0.25, 0.6, k)) * smooth(0, 0.06, k)];
        body.push(circle(...lobe), neck([mx, my, r], lobe, 3));
      }
    }
    if (r > 0.3) paper.fill(new Path2D(body.join("")));
  }

  const wake = ticker((dt) => {
    if (playing) {
      clock += dt;
      next(dt);
    }
    turn.forEach((s) => s.step(dt));
    paint(dt);
    return playing;
  });

  const onMove = (e) => {
    if (e.pointerType !== "mouse" || !playing) return;
    const box = canvas.getBoundingClientRect();
    mouse = [e.clientX - box.left, e.clientY - box.top];
    turn[0].to = clamp((mouse[0] / box.width) * 2 - 1, -1.5, 1.5) * 0.3;
    turn[1].to = clamp((mouse[1] / box.height) * 2 - 1, -1.5, 1.5) * -0.16;
  };
  const onLeave = () => { mouse = null; turn.forEach((s) => { s.to = 0; }); };
  const stage = canvas.closest("section") ?? canvas;
  stage.addEventListener("pointermove", onMove, { passive: true });
  stage.addEventListener("pointerleave", onLeave);
  const size = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => { measure(); wake(); });
  size?.observe(canvas);
  if (still) act.from = 0;
  measure();

  return {
    play(on) {
      playing = on && !still;
      wake();
    },
    /** Goes to one picture and stays there; `null` lets the story run on. */
    steer(n) {
      act.wish = n;
    },
    destroy() {
      wake.stop();
      size?.disconnect();
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerleave", onLeave);
    },
  };
}
