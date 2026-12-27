import { useCallback, useEffect, useRef, useState } from "react";
import { clamp, prefersStill, spring, ticker } from "@/lib/liquid";

const FOLD = 34; // degrees a card turns away once it has left the row
const LEAN = 3.2; // degrees a card leans at full speed

/**
 * The row of cards: arrows, dragging with a mouse, and its depth. Cards fold away at both ends, and lean with the speed of the row.
 * `onSettle(first, last)` tells which cards can be read once the row has come to rest.
 */
export default function useCardRail(onSettle) {
  const rail = useRef(null);
  const drag = useRef({ active: false, moved: false, startX: 0, startLeft: 0, lastX: 0, lastT: 0, v: 0 });
  const aim = useRef(null); // where `show` is taking the row; whoever moves it by hand lets go of that
  const settle = useRef(onSettle);
  const [edge, setEdge] = useState({ start: true, end: false });

  useEffect(() => { settle.current = onSettle; });

  /** Distance from one card to the next. */
  const stride = useCallback(() => {
    const [a, b] = rail.current.querySelectorAll("li");
    return b.offsetLeft - a.offsetLeft;
  }, []);
  /** The cards that stand fully in the row, as [first, last]. */
  const readable = useCallback(() => {
    const box = rail.current;
    const cards = [...box.querySelectorAll("li")];
    const first = cards[0].offsetLeft;
    const inside = cards.map((c) => c.offsetLeft - box.scrollLeft >= first - 24 && c.offsetLeft + c.offsetWidth - box.scrollLeft <= box.clientWidth + 8);
    const from = inside.indexOf(true);
    const nearest = Math.round(box.scrollLeft / stride());
    return from < 0 ? [nearest, nearest] : [from, inside.lastIndexOf(true)];
  }, [stride]);

  useEffect(() => {
    const box = rail.current;
    const cards = [...box.querySelectorAll("li")];
    const still = prefersStill();
    const lean = spring(0, 190, 17);
    let last = box.scrollLeft;
    let rest = 0;

    const pose = () => {
      const [step, first, width] = [stride(), cards[0].offsetLeft, cards[0].offsetWidth];
      cards.forEach((card, n) => {
        const left = n * step + first - box.scrollLeft;
        if (left < -2 * step || left > box.clientWidth + step) return;
        const gone = clamp((first - left) / step);
        const coming = clamp((left + width - box.clientWidth + first * 0.5) / step);
        card.style.transformOrigin = gone ? "100% 50%" : coming ? "0% 50%" : "50% 100%";
        card.style.transform = gone || coming || lean.value ? `perspective(1100px) rotateY(${(coming - gone) * FOLD}deg) rotate(${lean.value}deg)` : "";
        card.style.opacity = 1 - 0.6 * gone;
      });
    };
    const run = ticker((dt) => {
      const speed = (box.scrollLeft - last) / dt / 1000;
      last = box.scrollLeft;
      lean.to = clamp(-speed * 1.5, -LEAN, LEAN);
      const moving = lean.step(dt) || speed !== 0;
      pose();
      return moving;
    });
    const onScroll = () => {
      const start = box.scrollLeft < 4;
      const end = box.scrollLeft + box.clientWidth >= box.scrollWidth - 4;
      setEdge((e) => (e.start === start && e.end === end ? e : { start, end }));
      if (!still) run();
      clearTimeout(rest);
      rest = setTimeout(() => {
        if (aim.current !== null && Math.abs(box.scrollLeft - aim.current) < 4) aim.current = null; // brought here for a card, so that card stays
        else if (!drag.current.active) settle.current?.(...readable());
      }, 160);
    };
    const byHand = () => { aim.current = null; };
    const size = new ResizeObserver(onScroll);
    size.observe(box);
    box.addEventListener("scroll", onScroll, { passive: true });
    for (const type of ["wheel", "touchstart", "pointerdown"]) box.addEventListener(type, byHand, { passive: true });
    return () => {
      size.disconnect();
      box.removeEventListener("scroll", onScroll);
      for (const type of ["wheel", "touchstart", "pointerdown"]) box.removeEventListener(type, byHand);
      clearTimeout(rest);
      run.stop();
    };
  }, [readable, stride]);

  const scrollTo = useCallback((left) => rail.current.scrollTo({ left, behavior: prefersStill() ? "auto" : "smooth" }), []);

  // Moves by a screenful, keeping one card in view for context.
  const page = (dir) => {
    aim.current = null;
    const step = stride();
    const cards = Math.max(1, Math.floor(rail.current.clientWidth / step) - 1);
    scrollTo((Math.round(rail.current.scrollLeft / step) + dir * cards) * step);
  };
  /** Brings card `n` into the row, if it is not in it. */
  const show = useCallback((n) => {
    const [first, last] = readable();
    if (aim.current === null && n >= first && n <= last) return;
    // The last cards share the end of the row.
    const left = Math.min(n * stride(), rail.current.scrollWidth - rail.current.clientWidth);
    if (Math.abs(left - rail.current.scrollLeft) < 2) return;
    aim.current = left;
    scrollTo(left);
  }, [readable, scrollTo, stride]);

  // Touch and trackpads scroll natively; this adds dragging with a mouse.
  const onPointerDown = (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    Object.assign(drag.current, { active: true, moved: false, startX: e.clientX, startLeft: rail.current.scrollLeft, lastX: e.clientX, lastT: performance.now(), v: 0 });
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d.active) return;
    const dx = e.clientX - d.startX;
    if (!d.moved) {
      if (Math.abs(dx) < 6) return;
      d.moved = true;
      rail.current.style.scrollSnapType = "none";
      rail.current.setPointerCapture(e.pointerId);
    }
    rail.current.scrollLeft = d.startLeft - dx;
    const now = performance.now();
    if (now > d.lastT) d.v = (e.clientX - d.lastX) / (now - d.lastT);
    d.lastX = e.clientX;
    d.lastT = now;
  };
  const onPointerUp = () => {
    const d = drag.current;
    if (!d.active) return;
    d.active = false;
    if (!d.moved) return;
    const step = stride();
    // A flick carries on for two cards at most, then settles on one.
    const carry = clamp(-d.v * 280, -2 * step, 2 * step);
    const left = Math.round((rail.current.scrollLeft + carry) / step) * step;
    rail.current.style.scrollSnapType = "";
    scrollTo(left);
    // The click that ends a drag must not open a card.
    setTimeout(() => { d.moved = false; }, 0);
  };

  return {
    rail,
    edge,
    page,
    show,
    dragged: useCallback(() => drag.current.moved, []),
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
  };
}
