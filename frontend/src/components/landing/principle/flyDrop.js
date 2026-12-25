import { prefersStill } from "@/lib/liquid";

const middle = (el, box) => {
  const { left, top, width, height } = el.getBoundingClientRect();
  return [left - box.left + width / 2, top - box.top + height / 2];
};

/** Throws `drop` in an arc from one element to another, inside the box it is placed in. Done when it has landed. */
export default function flyDrop(drop, from, to) {
  if (prefersStill() || !drop.animate) return Promise.resolve();
  const box = drop.offsetParent.getBoundingClientRect();
  const [[x1, y1], [x2, y2]] = [middle(from, box), middle(to, box)];
  const size = to.offsetWidth / drop.offsetWidth;
  const put = (x, y, scale) => ({ opacity: 1, transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})` });
  const flight = drop.animate(
    [
      { ...put(x1, y1, 0.6), easing: "cubic-bezier(0.2, 0.7, 0.5, 1)" },
      { ...put((x1 + x2) / 2, Math.min(y1, y2) - 70, 1), easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
      put(x2, y2, size),
    ],
    { duration: 620 },
  );
  return flight.finished.catch(() => {}); // a new decision while it flies
}
