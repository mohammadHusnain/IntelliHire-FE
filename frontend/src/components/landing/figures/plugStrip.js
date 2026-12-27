import HL from "./hairline";

const { Cam, disposer, fade, facing, fit, flatDot, mk, open, place, pointer, prism, proj, put, register, rings, solid, tdone, tset, tval, tween, unproj } = HL;

/**
 * A strip of sockets with a plug hanging over each, on a cable that comes from above.
 * A plug that is switched on goes down into its socket and the lamp before it lights up; the one moved last is the bright one.
 */
const PITCH = 25, DEEP = 26, HIGH = 11, LIFT = 24, DIP = 7;
const PLUG_W = 15, PLUG_D = 16, PLUG_H = 19, NECK = 5, NECK_H = 6, PIN = 3.4, PIN_H = 8;

/** `onOver` is told which plug the pointer means, or null; `onPick` which one was pressed. */
export default function mountPlugStrip({ stage, svg }, count, { onOver, onPick }) {
  const bag = disposer();
  const long = count * PITCH;
  const C = Cam(45, 0.5, 2.5);
  const tall = HIGH + LIFT + PLUG_H + NECK_H;
  fit(C, [[0, 0, 0], [long, 0, 0], [0, DEEP, 0], [long, DEEP, 0], [0, 0, tall]], 200, 186);
  const P = proj(C), front = facing(C);
  const line = (cls, parent = svg) => mk("path", { class: cls }, parent);

  const strip = solid(svg);
  const [ring, inner] = rings(0, 0, long, DEEP, 6, 1.8);
  put(strip, prism(P, front, ring, inner, 0, HIGH));

  const mid = DEEP / 2 - 2;
  const plugs = Array.from({ length: count }, (_, n) => {
    const x = (n + 0.5) * PITCH;
    [-PIN, PIN].forEach((d) => place(flatDot(strip.g, C, 1.5, "dot off"), P(x + d, mid, HIGH)));
    const lamp = mk("circle", { r: 3, class: "lamp" }, svg);
    place(lamp, P(x, DEEP, HIGH / 2));
    return { x, lamp };
  });
  // Left to right, so a nearer plug covers the one behind it.
  plugs.forEach((plug) => {
    const { x } = plug;
    const g = mk("g", {}, svg);
    const cable = line("nf lo", g), pins = line("nf", g);
    cable.setAttribute("mask", fade(g, P(x, mid, tall)[1], P(x, mid, tall)[1] - 70, 1));
    Object.assign(plug, {
      cable, pins,
      body: solid(g), neck: solid(g),
      feet: rings(x - PLUG_W / 2, mid - PLUG_D / 2, x + PLUG_W / 2, mid + PLUG_D / 2, 4, 1.5),
      collar: rings(x - NECK / 2, mid - NECK / 2, x + NECK / 2, mid + NECK / 2, 2.4, 0.7),
      up: tween(LIFT),
      on: false,
    });
  });

  function draw(plug, up) {
    if (plug.drawn === up) return;
    plug.drawn = up;
    const { x } = plug, z = HIGH + up;
    put(plug.body, prism(P, front, ...plug.feet, z, z + PLUG_H));
    put(plug.neck, prism(P, front, ...plug.collar, z + PLUG_H, z + PLUG_H + NECK_H));
    const at = P(x, mid, z + PLUG_H + NECK_H);
    plug.cable.setAttribute("d", open([[at[0] - 2, at[1]], [at[0] - 2, 0]]) + open([[at[0] + 2, at[1]], [at[0] + 2, 0]]));
    plug.pins.setAttribute("d", [-PIN, PIN].map((d) => open([P(x + d, mid, z), P(x + d, mid, z - Math.min(up, PIN_H))])).join(""));
  }

  const loop = register(stage, (_, now) => {
    plugs.forEach((plug) => draw(plug, tval(plug.up, now)));
    return plugs.some((plug) => !tdone(plug.up, now));
  });
  bag.add(loop.unregister);

  let pointed = null;
  function settle() {
    const now = performance.now();
    plugs.forEach((plug, n) => tset(plug.up, plug.on ? 0 : LIFT - (n === pointed ? DIP : 0), now, 0));
    loop.wake();
  }

  /** `on`: for each plug whether it is in. `last`: the one that is bright, or null. */
  function set(on, last) {
    plugs.forEach((plug, n) => {
      plug.on = on[n];
      plug.lamp.classList.toggle("on", on[n]);
      plug.body.sil.classList.toggle("hi", on[n] && n === last);
    });
    settle();
  }
  /** A plug that is pointed at dips a little towards its socket. */
  function point(n) { pointed = n; settle(); }

  // Tested on the strip itself, which never moves, and a little beyond it.
  const plugAt = ([x, y]) => {
    const [wx, wy] = unproj(C, x, y, HIGH + LIFT * 0.6);
    return wy < -22 || wy > DEEP + 22 || wx < 0 || wx >= long ? null : Math.floor(wx / PITCH);
  };
  let over = null;
  const say = (n) => { if (n !== over) onOver((over = n)); };
  bag.add(pointer(stage, {
    move: (p) => say(plugAt(p)),
    down: (p) => { const n = plugAt(p); if (n !== null) onPick(n); },
    leave: () => say(null),
  }));
  bag.add(() => svg.replaceChildren());
  return { set, point, destroy: bag.dispose };
}
