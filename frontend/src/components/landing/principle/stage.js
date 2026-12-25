import { circle, clamp, mix, neck, prefersStill, runningDrop, smooth, spring, ticker } from "@/lib/liquid";

/*
 * The logo and what runs between it and the four principles. The first two principles send a drop into the logo, the other two
 * get one from it. The last drop waits at its card until somebody decides; then it runs on and becomes the full stop.
 *
 * Everything is measured from the page: `[data-disc]` is the place of the logo, `[data-tile]` the cards, `[data-stop]` the full stop.
 * Cards beside the logo are reached from the side, cards below it from above.
 */
const BARS = 64;
const GAP = 950; // ms between two principles
const LAND = 380; // ms until the decision reaches the full stop
const INTO = [true, true, false, false];

const s2 = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
const between = ([ax, ay], [bx, by], t) => [mix(ax, bx, t), mix(ay, by, t)];

/** Starts a card's little picture, or starts it over. */
function play(tile) {
  if (tile.dataset.play !== "true") tile.dataset.play = "true";
  else tile.getAnimations?.({ subtree: true }).filter((a) => a.animationName?.startsWith("ws-")).forEach((a) => { a.currentTime = 0; a.play(); });
}

export default function mountStage(root) {
  const draw = Object.fromEntries([...root.querySelectorAll("[data-draw]")].map((el) => [el.dataset.draw, el]));
  const rings = [...root.querySelectorAll("[data-ring]")];
  const ripples = [...root.querySelectorAll("[data-ripple]")].map((el) => ({ el, t: 1, x: 0, y: 0, r: 0 }));
  const disc = root.querySelector("[data-disc]");
  const tiles = [...root.querySelectorAll("[data-tile]")];
  const stop = root.querySelector("[data-stop]");
  const flight = runningDrop(draw.flight, 9);

  const lean = [spring(0, 60, 15), spring(0, 60, 15)]; // the whole logo, towards the mouse
  const look = [spring(0, 120, 15), spring(0, 120, 15)]; // its dot
  const near = spring(0, 70, 15); // how close the mouse is
  const swell = spring(0, 260, 13);
  const voice = spring(0, 60, 14);
  const turn = spring(-Math.PI / 2, 26, 9); // where on the ring the point stands
  const springs = [...lean, ...look, near, swell, voice, turn];

  let centre = [0, 0];
  let r = 0;
  let routes = [];
  let pointer = 0; // the direction of the mouse, seen from the logo
  let mouse = false;
  let runs = []; // the drops on their way
  let clock = 0;
  let busy = 0; // seconds the AI still has something to say
  let still = prefersStill();
  let queue = [];
  let timer = 0;
  let landing = 0;
  let last = -Infinity;

  const boxOf = (el) => {
    const [b, o] = [el.getBoundingClientRect(), root.getBoundingClientRect()];
    return { left: b.left - o.left, right: b.right - o.left, top: b.top - o.top, x: b.left - o.left + b.width / 2, y: b.top - o.top + b.height / 2, w: b.width };
  };

  function measure() {
    const d = boxOf(disc);
    [centre, r] = [[d.x, d.y], d.w / 2];
    routes = tiles.map((tile) => {
      const t = boxOf(tile);
      const left = t.right < d.x - r;
      if (left || t.left > d.x + r) {
        const end = [left ? t.right : t.left, t.y];
        return { end, bend: [mix(d.x, end[0], 0.46), t.y] };
      }
      return { end: [t.x, t.top], bend: [t.x, mix(d.y + r, t.top, 0.3)] };
    });
  }

  const along = ({ bend, end }, c, t) => between(between(c, bend, t), between(bend, end, t), t);

  function ripple(x, y, size) {
    const free = ripples.find((one) => one.t >= 1);
    if (free) Object.assign(free, { t: 0, x, y, r: size });
  }

  function paint(dt) {
    const c = [centre[0] + lean[0].value * 5, centre[1] + lean[1].value * 5];
    const R = r + swell.value;
    const skin = [circle(...c, R)];
    const dots = [];

    runs.forEach((run) => {
      const route = routes[run.n];
      if (run.wait > 0 || !route) return;
      const p = clamp(run.age / run.lasts);
      const t = run.into ? 1 - p * p * (3 - 2 * p) : 1 - (1 - p) ** 2.2;
      const here = along(route, c, t);
      const far = Math.hypot(here[0] - c[0], here[1] - c[1]);
      const inside = smooth(R + 2, R - 14, far);
      if (run.into && !run.swallowed && far < R) {
        run.swallowed = true;
        swell.speed += 70;
        ripple(...c, R);
        busy = 1.5;
      }
      if (inside < 1) {
        const size = 7 * (1 - inside);
        const behind = along(route, c, clamp(t + (run.into ? 0.1 : -0.1) * (1 - p * 0.7)));
        dots.push(circle(...here, size), circle(...behind, size * 0.5), neck([...here, size], [...behind, size * 0.5], 9));
      }
      // The skin comes out to meet it, or lets it go.
      const meet = smooth(R + 46, R + 10, far) * smooth(R - 18, R - 5, far);
      if (meet > 0) {
        const reach = mix(R - 16, far, meet);
        const tip = [c[0] + ((here[0] - c[0]) / far) * reach, c[1] + ((here[1] - c[1]) / far) * reach, 8 + 6 * meet];
        skin.push(circle(...tip), neck([...c, R], tip, 4));
      }
    });

    draw.routes.setAttribute("d", routes.map(({ bend, end }) => `M${s2(c)}Q${s2(bend)} ${s2(end)}`).join(""));
    draw.skin.setAttribute("d", skin.join(""));
    draw.dots.setAttribute("d", dots.join(""));

    rings.forEach((ring, n) => {
      ring.setAttribute("cx", centre[0] - lean[0].value * 4 * n);
      ring.setAttribute("cy", centre[1] - lean[1].value * 4 * n);
      ring.setAttribute("r", r * (1.6 + n * 0.32));
    });
    const [ox, oy] = [centre[0] - lean[0].value * 4, centre[1] - lean[1].value * 4];
    draw.point.setAttribute("cx", ox + Math.cos(turn.value) * r * 1.92);
    draw.point.setAttribute("cy", oy + Math.sin(turn.value) * r * 1.92);

    // Marks around the logo: a quiet pattern at rest, taller where the mouse is, alive while the AI works.
    draw.voice.setAttribute("d", Array.from({ length: BARS }, (_, n) => {
      const a = (n / BARS) * Math.PI * 2;
      const rest = 5 + 7 * Math.abs(Math.sin(n * 1.9) * Math.cos(n * 0.7));
      const loud = voice.value * 15 * Math.abs(Math.sin(clock * 6 + n * 1.7) * Math.cos(clock * 2.7 + n * 0.6));
      const heard = near.value * 17 * Math.max(0, Math.cos(a - pointer)) ** 7;
      const [from, to] = [R + 13, R + 13 + rest + loud + heard];
      return `M${s2([c[0] + Math.cos(a) * from, c[1] + Math.sin(a) * from])}L${s2([c[0] + Math.cos(a) * to, c[1] + Math.sin(a) * to])}`;
    }).join(""));

    // The logo stands a little in front of its disc, and its dot in front of the logo.
    const k = R * 0.0058;
    const [lx, ly] = [c[0] + lean[0].value * 4, c[1] + lean[1].value * 4];
    draw.logo.setAttribute("transform", `translate(${s2([lx - 128 * k, ly - 127.5 * k])}) scale(${k.toFixed(4)})`);
    draw.eye.setAttribute("cx", (131.5 + look[0].value * 9).toFixed(2));
    draw.eye.setAttribute("cy", (61 + look[1].value * 7).toFixed(2));

    ripples.forEach((one) => {
      one.t = Math.min(1, one.t + dt / 0.9);
      const out = 1 - (1 - one.t) ** 3;
      one.el.setAttribute("cx", one.x);
      one.el.setAttribute("cy", one.y);
      one.el.setAttribute("r", one.r * (1 + out * (one.r > 30 ? 0.9 : 3.4)));
      one.el.style.opacity = 0.9 * (1 - one.t);
    });
  }

  const wake = ticker((dt) => {
    clock += dt;
    busy = Math.max(0, busy - dt);
    voice.to = busy > 0 ? 1 : 0;
    runs.forEach((run) => {
      if (run.wait > 0) run.wait -= dt;
      else run.age += dt;
      if (run.age >= run.lasts) run.done?.();
    });
    runs = runs.filter((run) => run.age < run.lasts);
    const moving = springs.map((s) => s.step(dt)).some(Boolean);
    paint(dt);
    return moving || busy > 0 || runs.length > 0 || ripples.some((one) => one.t < 1);
  });

  /** The dot looks at something, and the point on the ring goes there by the shorter way. */
  function face([x, y]) {
    const [dx, dy] = [x - centre[0], y - centre[1]];
    const far = Math.hypot(dx, dy) || 1;
    look[0].to = dx / Math.max(far, r * 2);
    look[1].to = dy / Math.max(far, r * 2);
    return Math.atan2(dy, dx);
  }
  function turnTo(angle) {
    const gap = angle - turn.value;
    turn.to = turn.value + Math.atan2(Math.sin(gap), Math.cos(gap));
  }

  function run(n) {
    const tile = tiles[n];
    turnTo(face(routes[n].end));
    if (INTO[n]) {
      play(tile);
      runs.push({ n, into: true, wait: 0.35, age: 0, lasts: 0.95 });
    } else {
      busy = Math.max(busy, 0.5);
      runs.push({ n, into: false, wait: 0, age: 0, lasts: 0.95, done: () => play(tile) });
    }
    wake();
  }

  function next() {
    clearTimeout(timer);
    if (!queue.length) return;
    const wait = last + GAP - performance.now();
    if (wait > 0) {
      timer = setTimeout(next, wait);
      return;
    }
    last = performance.now();
    run(queue.shift());
    next();
  }

  const onMove = (e) => {
    if (e.pointerType !== "mouse" || still) return;
    const b = root.getBoundingClientRect();
    const [x, y] = [e.clientX - b.left, e.clientY - b.top];
    lean[0].to = clamp((x / b.width) * 2 - 1, -1.2, 1.2);
    lean[1].to = clamp((y / b.height) * 2 - 1, -1.2, 1.2);
    pointer = face([x, y]);
    near.to = smooth(r * 4.5, r * 1.2, Math.hypot(x - centre[0], y - centre[1]));
    mouse = true;
    wake();
  };
  const onLeave = () => {
    if (!mouse) return;
    mouse = false;
    [...lean, ...look, near].forEach((s) => { s.to = 0; });
    wake();
  };
  const ground = root.closest("section") ?? root;
  ground.addEventListener("pointermove", onMove, { passive: true });
  ground.addEventListener("pointerleave", onLeave);
  const size = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => { measure(); wake(); });
  if (size) size.observe(root);
  else measure();

  return {
    /** A card has come into view. They take their turn from first to last, never two at once. */
    seen(n) {
      still = prefersStill();
      if (still) {
        play(tiles[n]);
        return;
      }
      queue = [...queue, n].sort((a, b) => a - b);
      next();
    },
    /** Pointed at: plays it again, unless it is still at it. */
    again(n) {
      if (still || queue.length || tiles[n].dataset.play !== "true" || runs.length) return;
      run(n);
    },
    /** Somebody pressed `button`. The drop runs from there to the full stop; `landed` is called when it arrives. */
    decide(button, landed) {
      clearTimeout(landing);
      if (prefersStill() || !size) {
        landed();
        return;
      }
      const [from, to] = [boxOf(button), boxOf(stop)];
      draw.flight.style.opacity = 1;
      flight.to(from.x, from.y, true);
      flight.to(to.x, to.y);
      turnTo(face([to.x, to.y]));
      landing = setTimeout(() => {
        draw.flight.style.opacity = 0;
        ripple(to.x, to.y, to.w / 2);
        swell.speed += 40;
        wake();
        landed();
      }, LAND);
      wake();
    },
    destroy() {
      clearTimeout(timer);
      clearTimeout(landing);
      wake.stop();
      flight.stop();
      size?.disconnect();
      ground.removeEventListener("pointermove", onMove);
      ground.removeEventListener("pointerleave", onLeave);
    },
  };
}
