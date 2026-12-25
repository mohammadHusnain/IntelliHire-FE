import { useRef, useState } from "react";
import { useMotionValueEvent, useScroll } from "motion/react";
import LiquidDrop from "@/components/shared/LiquidDrop";
import useMedia, { ROOM_TO_PIN } from "@/hooks/useMedia";
import { scrollPageTo } from "@/lib/smoothScroll";

/** The numbers of a held section, as buttons. A line fills up to the current one, with a drop of ink at its head. */
export function StepBar({ steps, step, onStep, label, vertical = false, className = "" }) {
  const headOfLine = (box) => {
    const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = box.querySelector('[aria-current="step"]');
    return vertical ? [x + w - 1, y + h / 2] : [x + w / 2, y + h - 1];
  };
  return (
    <div className={`relative w-max ${className}`}>
      <ol aria-label={label} className={`lp-steps ${vertical ? "lp-steps-v" : ""}`}>
        {steps.map((name, n) => (
          <li key={name}>
            <button type="button" onClick={() => onStep(n)} aria-label={`Step ${n + 1}: ${name}`} aria-current={n === step ? "step" : undefined} data-on={n <= step}>
              {String(n + 1).padStart(2, "0")}
            </button>
          </li>
        ))}
      </ol>
      <LiquidDrop at={step} place={headOfLine} r={5.5} />
    </div>
  );
}

/**
 * A section that holds still while the reader scrolls through its steps: `Held` draws it, given `step` and `goTo(step)`.
 * Where there is no room for that, `Plain` is shown instead. `screens` is how much scrolling one step takes.
 */
export default function PinnedSteps({ id, count, screens, Held, Plain }) {
  const ref = useRef(null);
  const pinned = useMedia(ROOM_TO_PIN);
  const [step, setStep] = useState(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (v) => setStep(Math.max(0, Math.min(count - 1, Math.floor(v * count)))));

  const goTo = (n) => {
    const box = ref.current.getBoundingClientRect();
    scrollPageTo(box.top + window.scrollY + ((n + 0.5) / count) * (box.height - window.innerHeight), "smooth");
  };

  return (
    <section id={id} ref={ref} className="relative" style={pinned ? { height: `${100 + count * screens * 100}svh` } : undefined}>
      <div className={pinned ? "sticky top-0 flex h-svh items-center overflow-clip" : "py-20 sm:py-28"}>
        {pinned ? <Held step={step} goTo={goTo} /> : <Plain />}
      </div>
    </section>
  );
}
