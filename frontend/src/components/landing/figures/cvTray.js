import HL from "./hairline";

const { Cam, clamp, circ, disposer, facing, fillet, fit, hull, mk, open, place, pointer, poly, proj, rad, register, ringAt, rrect, run, seg, tdone, tset, tval, tween } = HL;

/**
 * A drawer of CVs: one card for each role, and a divider with a tab in front of each field, its dots counting the cards.
 * The card under the pointer stands up while the others lean away from it, outwards. A whole field can be raised too.
 */
const W = 84, H = 54, GAP = 4.4, TAB_W = 12, TAB_H = 8;
const REST = -12, BACK = -24, FWD = 20, LIFT = 16, STEP = 30;
const X0 = -5, X1 = W + 5, Y0 = -9, WALL = 20, ROUND = 6, RIM = 2.4;

const leftFirst = (pts) => (pts[0][0] <= pts[pts.length - 1][0] ? pts : pts.slice().reverse());

/** The drawer itself: `far` is painted before the cards, `near` after them. */
function drawer(P, front, y1) {
  const outer = rrect(X0, Y0, X1, y1, ROUND, 6), inner = rrect(X0 + RIM, Y0 + RIM, X1 - RIM, y1 - RIM, ROUND - RIM, 6);
  const [rimIn, rimOut, foot] = [[inner, WALL], [outer, WALL], [outer, 0]].map(([ring, z]) => leftFirst(ringAt(P, run(ring, front), z)));
  const mid = (X0 + X1) / 2;
  const pull = (w, z0, z1, r) => poly(rrect(mid - w, z0, mid + w, z1, r, 5).map((q) => P(q.u, y1, q.v)));
  return {
    far: [
      [poly(hull(ringAt(P, outer, 0).concat(ringAt(P, outer, WALL)))), "sil"],
      [poly(ringAt(P, inner, WALL)), "nf"],
      [open(ringAt(P, run(inner, (q) => !front(q)), 2.5)), "nf lo"],
    ],
    near: [
      [poly([...rimIn, rimOut[rimOut.length - 1], ...foot.slice().reverse(), rimOut[0]]), "fo"],
      [open(rimOut), "nf lo"],
      [open(rimIn), "nf"],
      [open([rimOut[0], ...foot, rimOut[rimOut.length - 1]]), "nf sil"],
      [pull(11, 6.5, 12.5, 3), "nf"],
      [pull(9.4, 8, 11, 1.5), "nf lo"],
    ],
  };
}

const CARD = fillet([[0, 0], [W, 0], [W, H], [0, H]], [1, 1, 3.2, 3.2]);
const divider = (t) => fillet([[0, 0], [W, 0], [W, H], [t + TAB_W, H], [t + TAB_W, H + TAB_H], [t, H + TAB_H], [t, H], [0, H]], [1, 1, 3.2, 1.2, 2.2, 2.2, 1.2, 3.2]);
const PHOTO = circ(5.5, 24);
const LINES = [[26, 58, H - 11], [26, 46, H - 17], [8, 76, H - 28], [8, 70, H - 35], [8, 74, H - 42]];

/** `counts`: how many cards each field has, from the back. `onOver` and `onPick` are told which slot the pointer means, or null. */
export default function mountCvTray({ stage, svg }, counts, { onOver, onPick }) {
  const bag = disposer();
  const slots = counts.flatMap((count, field) => [...Array.from({ length: count }, (_, card) => ({ field, card })), { field, count }]);
  const last = slots.length - 1, y1 = last * GAP + 9;

  const C = Cam(45, 0.5, 1.5);
  fit(C, [[X0, Y0, 0], [X1, y1, 0], [X1, Y0, 0], [X0, y1, 0], [X0, Y0, H + TAB_H + LIFT], [X1, Y0, H + LIFT]], 200, 162);
  const P = proj(C);
  const { far, near } = drawer(P, facing(C), y1);
  const paint = ([d, cls]) => mk("path", { d, class: cls }, svg);

  far.forEach(paint);
  const cards = slots.map(({ field, count }) => {
    const g = mk("g", {}, svg);
    const tab = 3 + field * ((W - 6 - TAB_W) / (counts.length - 1));
    return {
      shape: count ? divider(tab) : CARD,
      tab,
      face: mk("path", { class: "sil" }, g),
      text: mk("path", { class: "nf lo" }, g),
      dots: Array.from({ length: count ?? 0 }, () => mk("circle", { r: 0.95, class: "dot m" }, g)),
      lean: tween(REST),
      lift: tween(0),
    };
  });
  near.forEach(paint);

  function draw(card, i, lean, lift) {
    if (card.lean0 === lean && card.lift0 === lift) return;
    Object.assign(card, { lean0: lean, lift0: lift });
    const s = Math.sin(rad(lean)), c = Math.cos(rad(lean));
    const at = (u, v) => P(u, i * GAP + v * s, v * c + lift);
    card.face.setAttribute("d", poly(card.shape.map(([u, v]) => at(u, v))));
    // What is written on a card shows only once it is pulled.
    card.text.setAttribute("d", lift && !card.dots.length ? poly(PHOTO.map((q) => at(q.u + 14, q.v + H - 13))) + LINES.map(([a, b, v]) => seg(at(a, v), at(b, v))).join("") : "");
    card.dots.forEach((dot, n) => place(dot, at(card.tab + TAB_W / 2 + ((n % 4) - 1.5) * 2.4, H + TAB_H / 2 + 1.2 - Math.floor(n / 4) * 2.6)));
  }

  const loop = register(stage, (_, now) => {
    cards.forEach((card, i) => draw(card, i, tval(card.lean, now), tval(card.lift, now)));
    return cards.some((card) => !tdone(card.lean, now) || !tdone(card.lift, now));
  });
  bag.add(loop.unregister);

  // Bands along the resting top edges. They never move, so a rising card cannot slip out from under the pointer.
  const top = (i) => P(W / 2, i * GAP + H * Math.sin(rad(REST)), H * Math.cos(rad(REST)));
  const [ox, oy] = top(0), next = top(1), base = P(0, 0, 0), side = P(1, 0, 0);
  const [dx, dy, ex, ey] = [next[0] - ox, next[1] - oy, side[0] - base[0], side[1] - base[1]];
  const det = dx * ey - dy * ex;
  function slotAt([x, y]) {
    const [qx, qy] = [x - ox, y - oy];
    const along = (qx * ey - qy * ex) / det, across = (dx * qy - dy * qx) / det;
    return Math.abs(across) > W / 2 + 6 || along < -2 || along > last + 4 ? null : clamp(Math.round(along), 0, last);
  }

  let from = 0;
  /** Raises one card, or every card of a field: `{ field, card }` or `{ field }`. */
  function show({ field, card }) {
    const now = performance.now();
    const one = card === undefined ? -1 : slots.findIndex((s) => s.field === field && s.card === card);
    const centre = one >= 0 ? one : slots.findIndex((s) => s.field === field) + (counts[field] >> 1);
    cards.forEach((c, i) => {
      const up = one >= 0 ? i === one : slots[i].field === field;
      const wait = Math.min(Math.abs(i - (one >= 0 ? one : from)), 8) * STEP;
      tset(c.lean, one < 0 ? REST : i < one ? BACK : i > one ? FWD : 0, now, wait);
      tset(c.lift, up ? LIFT : 0, now, wait);
      c.face.classList.toggle("hi", up);
    });
    from = centre;
    loop.wake();
  }

  let over = null;
  const say = (i) => { if (i !== over) onOver(slots[(over = i)] ?? null); };
  bag.add(pointer(stage, {
    move: (p) => say(slotAt(p)),
    down: (p) => { const slot = slots[slotAt(p)]; if (slot) onPick(slot); },
    leave: () => say(null),
  }));
  bag.add(() => svg.replaceChildren());
  return { show, destroy: bag.dispose };
}
