import { prefersStill } from "@/lib/liquid";

const middle = ({ left, top, width, height }, box) => [left - box.left + width / 2, top - box.top + height / 2];

/**
 * Throws `drop` in an arc from one place to an element, inside the box it is placed in, growing or shrinking from the size of one to the other.
 * True when it has landed, false when another throw took its place.
 */
export default function flyDrop(drop, from, to) {
  if (prefersStill() || !drop.animate) return Promise.resolve(true);
  const box = drop.offsetParent.getBoundingClientRect();
  const target = to.getBoundingClientRect();
  const [[x1, y1], [x2, y2]] = [middle(from, box), middle(target, box)];
  const [size1, size2] = [from.width / drop.offsetWidth, target.width / drop.offsetWidth];
  const put = (x, y, scale) => ({ opacity: 1, transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})` });
  drop.getAnimations().forEach((flight) => flight.cancel());
  const flight = drop.animate(
    [
      { ...put(x1, y1, size1), easing: "cubic-bezier(0.2, 0.7, 0.5, 1)" },
      { ...put((x1 + x2) / 2, Math.min(y1, y2) - 60, (size1 + size2) / 2), easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
      put(x2, y2, size2),
    ],
    { duration: 820 },
  );
  return flight.finished.then(() => true, () => false);
}
