import HL from "./hairline";

const { Cam, disposer, facing, fit, flatDot, lerp, mk, place, pointer, prism, proj, put, reducedMotion, register, rings, solid, tdone, tset, tval, tween, unproj } = HL;

/**
 * A staircase of six blocks, one for each step of a hire, each with its number in dots on its front edge.
 * A ball, the dot of our logo, stands on the block that is meant. `climb` builds the stairs: every block comes up as the ball reaches it.
 */
const STEPS = 6, WIDE = 60, DEEP = 23, GAP = 1.8, RISE = 12.5, FLAT = 3, LIFT = 9, HOP = 15, BALL = 9, WAIT = 45;
const LEAD = 440; // the ball leaves this much before its beat, so it lands on it

const front0 = (n) => -n * DEEP, back0 = (n) => -(n + 1) * DEEP + GAP;
const middle = (n) => (front0(n) + back0(n)) / 2;
const full = (n) => (n + 1) * RISE;

/** `onOver` is told which step the pointer means, or null. */
export default function mountStairs({ stage, svg }, { onOver }) {
  const bag = disposer();
  const C = Cam(45, 0.5, 1.82);
  const top = full(STEPS - 1) + LIFT;
  fit(C, [[0, 0, 0], [WIDE, 0, 0], [WIDE, back0(5), 0], [0, back0(5), top + HOP], [0, 0, 0]], 200, 172);
  const P = proj(C), front = facing(C);

  // The highest block stands farthest away, so it is painted first.
  const blocks = Array.from({ length: STEPS }, (_, i) => STEPS - 1 - i).map((n) => {
    const [ring, inner] = rings(0, back0(n), WIDE, front0(n), 3, 1.6);
    const s = solid(svg);
    return { n, ring, inner, s, dots: Array.from({ length: n + 1 }, () => flatDot(s.g, C, 1.15, "dot m")), up: tween(1), lift: tween(0) };
  }).reverse();
  const ball = mk("circle", { r: BALL, class: "ball" }, svg);

  const height = (block, now) => lerp(FLAT, full(block.n), tval(block.up, now)) + tval(block.lift, now);
  function draw(block, z) {
    if (block.z === z) return;
    block.z = z;
    put(block.s, prism(P, front, block.ring, block.inner, 0, z));
    block.dots.forEach((dot, k) => place(dot, P(WIDE - 6 - k * 4.6, front0(block.n) - 5.2, z)));
  }

  let where = tween(STEPS - 1);
  let run = null;
  const settled = (now) => tdone(where, now) && blocks.every((b) => tdone(b.up, now) && tdone(b.lift, now));

  /** Sends the ball to a block. The others make room, spreading out from it. */
  function stand(n, now) {
    tset(where, n, now, 0);
    blocks.forEach((b) => {
      tset(b.lift, b.n === n ? LIFT : 0, now, Math.abs(b.n - n) * WAIT);
      b.s.sil.classList.toggle("hi", b.n === n);
    });
  }

  const loop = register(stage, (_, now) => {
    if (run) {
      const n = Math.min(STEPS - 1, Math.floor((now - run.from + LEAD) / run.beat));
      if (n > run.n) {
        run.n = n;
        tset(blocks[n].up, 1, now, 0);
        stand(n, now);
      }
      if (n === STEPS - 1) run = null;
    }
    const heights = blocks.map((b) => height(b, now));
    blocks.forEach((b, n) => draw(b, heights[n]));
    // Between two blocks the ball hops.
    const f = tval(where, now), a = Math.min(STEPS - 2, Math.floor(f)), t = f - a;
    const [x, y] = P(WIDE * 0.4, lerp(middle(a), middle(a + 1), t), Math.max(lerp(heights[a], heights[a + 1], t), 0) + HOP * 4 * t * (1 - t));
    place(ball, [x, y - BALL * 0.8]);
    return Boolean(run) || !settled(now);
  });
  bag.add(loop.unregister);

  /** Every block comes up from the floor as the ball reaches it, one each `beat` ms. For a reader who minds movement the stairs just stand. */
  function climb(beat) {
    if (reducedMotion()) return;
    const now = performance.now();
    where = tween(0);
    blocks.forEach((b) => { b.up = tween(b.n ? 0 : 1); b.lift = tween(0); });
    run = { from: now, beat, n: 0 };
    stand(0, now);
    loop.wake();
  }

  /** Points at one step from outside. Null: the ball goes back to the top, where the hire is made. */
  function show(n) {
    const now = performance.now();
    run = null;
    blocks.forEach((b) => tset(b.up, 1, now, 0));
    stand(n ?? STEPS - 1, now);
    loop.wake();
  }

  // The pointer is tested against each block's own full height, never against what is moving.
  const stepAt = ([x, y]) => {
    const [n, off] = blocks.map((b) => {
      const [wx, wy] = unproj(C, x, y, full(b.n));
      return [b.n, wx < -10 || wx > WIDE + 34 ? Infinity : Math.abs(wy - middle(b.n))];
    }).reduce((best, one) => (one[1] < best[1] ? one : best));
    return off > DEEP ? null : n;
  };
  let over = null;
  const say = (n) => { if (n !== over) onOver((over = n)); };
  bag.add(pointer(stage, { move: (p) => say(stepAt(p)), leave: () => say(null) }));
  bag.add(() => svg.replaceChildren());

  stand(STEPS - 1, performance.now());
  return { climb, show, destroy: bag.dispose };
}
