import { circle, clamp, mix, neck, prefersStill, smooth, spring, ticker } from "@/lib/liquid";

/*
 * The picture of the six steps, as something liquid. The disc in the middle is IntelliHire. What a step is about leaves it as a drop,
 * on a neck that stretches and snaps, and opens into its label. Along each line an orange drop then runs: into the disc, whose skin
 * reaches out and closes over it, or out of it. On the steps the AI does, a voice stands around the disc.
 *
 * The labels are ordinary HTML with their place in `data-x`, `data-y` (percent) and `data-way`. This only moves them, and draws the rest.
 */
const LAP = 2.6; // seconds an orange drop takes from one end to the other
const DROP = 4.6;
const BARS = 44;

const lerp2 = ([ax, ay], [bx, by], t) => [mix(ax, bx, t), mix(ay, by, t)];
const s2 = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;

export default function mountHub(root) {
  const draw = Object.fromEntries([...root.querySelectorAll("[data-draw]")].map((el) => [el.dataset.draw, el]));
  const ripples = [...root.querySelectorAll("[data-ripple]")].map((el) => ({ el, t: 1 }));
  const rings = [...root.querySelectorAll("[data-ring]")];
  const middle = root.querySelector(".pipe-centre");
  const things = [...root.querySelectorAll(".pipe-thing")].map((el) => ({
    el,
    step: Number(el.dataset.step),
    x: Number(el.dataset.x) / 100,
    y: Number(el.dataset.y) / 100,
    into: el.dataset.way === "in",
    counts: [...el.querySelectorAll("[data-count]")].map((c) => [c, Number(c.dataset.count)]),
    out: 0, // 0 inside the disc, 1 at its place
    from: 0,
    to: 0,
    age: 0, // seconds since it was told to move; below 0 it still waits
    lasts: 1,
    lap: 0,
  }));
  const mouse = [spring(0, 60, 15), spring(0, 60, 15)];
  const swell = spring(0, 260, 13);
  const decides = spring(0, 90, 16);
  const voice = spring(0, 70, 15);
  let [w, h, big] = [0, 0, 0];
  let clock = 0;
  let playing = false;
  let still = prefersStill();

  function measure() {
    [w, h, big] = [root.clientWidth, root.clientHeight, middle.offsetWidth / 2];
    rings.forEach((ring, n) => {
      ring.setAttribute("cx", w / 2);
      ring.setAttribute("cy", h / 2);
      ring.setAttribute("r", big * (1.72 + n * 0.86));
    });
    ripples.forEach(({ el }) => { el.setAttribute("cx", w / 2); el.setAttribute("cy", h / 2); });
  }

  /** The line a thing stands on: from the disc, bowed a little, to its place. The mouse shifts the far end. */
  function route(t, n) {
    const c = [w / 2, h / 2];
    const depth = 5 + (n % 3) * 4;
    const [mx, my] = [mouse[0].value * depth, mouse[1].value * depth];
    const end = [t.x * w + mx, t.y * h + my];
    const bend = [(0.5 + (t.x - 0.5) * 0.35) * w + mx / 2, (t.y + (0.5 - t.y) * 0.15) * h + my / 2];
    return { c, bend, end, at: (s) => lerp2(lerp2(c, bend, s), lerp2(bend, end, s), s) };
  }

  /** Where on its line a thing leaves the disc. */
  function edgeOf(line) {
    let s = 0;
    while (s < 1 && Math.hypot(...line.at(s).map((v, i) => v - line.c[i])) < big * 0.72) s += 0.02;
    return s;
  }

  function paint(dt) {
    const c = [w / 2, h / 2];
    const r = big + swell.value;
    const alone = decides.value; // 1 once a person stands in the middle and the disc has stepped back
    const skin = [circle(c[0] - 0.92 * r * alone, c[1] - 0.76 * r * alone, r * mix(1, 0.72, alone))];
    const person = [circle(...c, r * alone)];
    const body = alone > 0.5 ? person : skin;
    const [routes, dots] = [[], []];

    things.forEach((t, n) => {
      const seen = t.to > 0 || t.out > 0;
      t.el.style.visibility = seen ? "visible" : "hidden";
      if (!seen) return;
      const line = route(t, n);
      const s = mix(edgeOf(line), 1, t.out);
      const here = line.at(s);
      routes.push(`M${s2(line.c)}Q${s2(lerp2(line.c, line.bend, s))} ${s2(here)}`);

      const open = smooth(0.62, 1, t.out);
      t.el.style.transform = `translate(${(here[0] - t.x * w).toFixed(1)}px, ${(here[1] - t.y * h).toFixed(1)}px) scale(${(0.3 + 0.7 * open).toFixed(3)})`;
      t.el.style.opacity = smooth(0.6, 0.82, t.out);
      t.counts.forEach(([el, full]) => { el.textContent = Math.round(full * smooth(0.6, 1, t.out)); });

      if (t.out > 0 && t.out < 0.97) {
        const size = mix(big * 0.36, 13, smooth(0, 0.5, t.out)) * (1 - smooth(0.78, 0.97, t.out));
        body.push(circle(...here, size), neck([...c, r], [...here, size], 3.4));
      }
      if (t.out < 1 || still) return;

      if (playing) t.lap += dt / LAP;
      const gone = t.lap % 1;
      const run = t.into ? 1 - gone : gone;
      const p = line.at(run);
      const far = Math.hypot(p[0] - c[0], p[1] - c[1]);
      const inside = smooth(r + 2, r - 12, far);
      // Swallowed: the disc shivers, and a ring runs outwards.
      if (t.into && t.far > r - 2 && far <= r - 2) {
        swell.speed += 46;
        const ripple = ripples.find((x) => x.t >= 1);
        if (ripple) ripple.t = 0;
      }
      t.far = far;
      if (inside < 1) {
        const size = DROP * (1 - inside);
        const behind = line.at(clamp(run + (t.into ? 0.045 : -0.045)));
        dots.push(circle(...p, size), circle(...behind, size * 0.52), neck([...p, size], [...behind, size * 0.52], 8));
      }
      // The skin comes out to meet it, or lets it go.
      const meet = smooth(r + 30, r + 7, far) * smooth(r - 14, r - 4, far);
      if (meet > 0 && far > 0) {
        const reach = mix(r - 11, far, meet);
        const tip = [c[0] + ((p[0] - c[0]) / far) * reach, c[1] + ((p[1] - c[1]) / far) * reach, 6 + 4 * meet];
        body.push(circle(...tip), neck([...c, r], tip, 4));
      }
    });

    draw.routes.setAttribute("d", routes.join(""));
    draw.skin.setAttribute("d", skin.join(""));
    draw.person.setAttribute("d", person.join(""));
    draw.dots.setAttribute("d", dots.join(""));
    // Standing still, the direction is shown by dots along the lines.
    draw.trail.setAttribute("d", still ? routes.join("") : "");

    draw.voice.style.opacity = voice.value;
    if (voice.value > 0.01) {
      draw.voice.setAttribute("d", Array.from({ length: BARS }, (_, n) => {
        const a = (n / BARS) * Math.PI * 2;
        const loud = still ? 0.5 : 0.5 + 0.5 * Math.sin(clock * 7 + n * 1.9) * Math.cos(clock * 3.1 + n * 0.7);
        const [near, far] = [r + 9, r + 11 + 12 * loud * voice.value];
        return `M${s2([c[0] + Math.cos(a) * near, c[1] + Math.sin(a) * near])}L${s2([c[0] + Math.cos(a) * far, c[1] + Math.sin(a) * far])}`;
      }).join(""));
    }
    ripples.forEach((ripple) => {
      ripple.t = Math.min(1, ripple.t + dt / 1.1);
      const t = 1 - (1 - ripple.t) ** 3;
      ripple.el.setAttribute("r", big * (1 + t * 1.5));
      ripple.el.style.opacity = 0.9 * (1 - ripple.t);
    });
  }

  const wake = ticker((dt) => {
    clock += playing ? dt : 0;
    let moving = playing;
    things.forEach((t) => {
      if (t.out === t.to) return;
      t.age += dt;
      const p = clamp(t.age / t.lasts);
      // It leaves slowly, on its neck, and lands softly.
      const eased = t.to ? 1 - (1 - p * p * (3 - 2 * p)) ** 1.7 : p * p;
      t.out = p >= 1 ? t.to : mix(t.from, t.to, eased);
      moving = true;
    });
    [...mouse, swell, decides, voice].forEach((s) => { moving = s.step(dt) || moving; });
    if (ripples.some((x) => x.t < 1)) moving = true;
    paint(dt);
    return moving;
  });

  const onMove = (e) => {
    if (e.pointerType !== "mouse" || still) return;
    const box = root.getBoundingClientRect();
    mouse[0].to = clamp(((e.clientX - box.left) / box.width) * 2 - 1, -1.4, 1.4);
    mouse[1].to = clamp(((e.clientY - box.top) / box.height) * 2 - 1, -1.4, 1.4);
    wake();
  };
  const onLeave = () => { mouse.forEach((s) => { s.to = 0; }); wake(); };
  const stage = root.closest("section") ?? root;
  stage.addEventListener("pointermove", onMove, { passive: true });
  stage.addEventListener("pointerleave", onLeave);
  const size = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => { measure(); wake(); });
  size?.observe(root);
  measure();

  return {
    /** Goes to a step; `null` pulls everything in. `who` is who does it, `person` whether somebody stands in the middle. */
    show(step, { who, person }) {
      still = prefersStill();
      let turn = 0;
      things.forEach((t) => {
        const to = t.step === step ? 1 : 0;
        if (to && t.to !== 1) t.lap = turn * 0.31;
        if (still) Object.assign(t, { out: to, to });
        else if (to !== t.to) Object.assign(t, { from: t.out, to, age: to ? -0.16 - turn * 0.1 : 0, lasts: to ? 1.05 : 0.34 });
        if (to) turn += 1;
      });
      const aim = (s, on) => (still ? s.jump(on ? 1 : 0) : (s.to = on ? 1 : 0));
      aim(decides, person);
      aim(voice, who === "AI" && step !== null);
      paint(0);
      wake();
    },
    play(on) {
      playing = on && !prefersStill();
      wake();
    },
    destroy() {
      wake.stop();
      size?.disconnect();
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerleave", onLeave);
    },
  };
}
