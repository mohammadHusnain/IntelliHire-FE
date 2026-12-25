import { useRef } from "react";
import { m, useScroll, useTransform } from "motion/react";
import useMedia, { ROOM_TO_PIN } from "@/hooks/useMedia";

function Card({ index, total, progress, stacked, children }) {
  // While the next card slides over it, this one steps back.
  const covered = [index / total, (index + 1) / total];
  const last = index === total - 1;
  const scale = useTransform(progress, covered, [1, last ? 1 : 0.95]);
  const veil = useTransform(progress, covered, [0, last ? 0 : 0.6]);

  return (
    <li className="lp-stacked" style={{ "--n": index }}>
      <m.div className="lp-card relative h-full origin-top" style={stacked ? { scale } : undefined}>
        {children}
        {stacked && <m.div aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[var(--paper)]" style={{ opacity: veil }} />}
      </m.div>
    </li>
  );
}

/** Full-width cards that slide over one another like sheets of paper. On small screens they are a plain list. */
export default function StackedCards({ items, render }) {
  const ref = useRef(null);
  const stacked = useMedia(ROOM_TO_PIN);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 96px", "end 96px"] });

  return (
    <ol ref={ref} className="relative grid gap-4 lg:gap-6">
      {items.map((item, index) => (
        <Card key={item.key} index={index} total={items.length} progress={scrollYProgress} stacked={stacked}>
          {render(item)}
        </Card>
      ))}
    </ol>
  );
}
