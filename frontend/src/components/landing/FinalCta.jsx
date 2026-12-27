import { useEffect, useRef, useState } from "react";
import { m, useScroll, useTransform } from "motion/react";
import useInView from "@/hooks/useInView";
import useReducedMotion from "@/hooks/useReducedMotion";
import SplitHeading from "./motion/SplitHeading";
import PauseButton from "./PauseButton";
import PillButton from "./PillButton";
import mountDust from "./figures/dust";

const STORY = ["A CV", "An interview", "A hire"];
const INTERVIEW = 1;
const HIRE = 2;

/** The points of light and, under them, which of the three they show. `wish` is the picture asked for by what is pointed at. */
function Dust({ wish }) {
  const [box, near] = useInView({ threshold: 0.3, once: false });
  const canvas = useRef(null);
  const dust = useRef(null);
  const reduced = useReducedMotion();
  const [now, setNow] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    dust.current = mountDust(canvas.current, { onPicture: setNow });
    return () => dust.current.destroy();
  }, [reduced]);
  useEffect(() => dust.current.play(near && !paused), [near, paused, reduced]);
  useEffect(() => dust.current.steer(wish), [wish, reduced]);

  return (
    <div ref={box} className="lp-dust">
      <canvas ref={canvas} role="img" aria-label="Points of light that form a CV, then a voice, then a tick" />
      {!reduced && (
        <div className="flex items-center justify-center gap-5">
          <ol aria-hidden="true" className="flex gap-5 text-[15px]">
            {STORY.map((name, n) => <li key={name} data-on={n === now} className="lp-dust-now">{name}</li>)}
          </ol>
          <PauseButton paused={paused} onToggle={() => setPaused((v) => !v)} what="the picture" />
        </div>
      )}
    </div>
  );
}

export default function FinalCta() {
  const section = useRef(null);
  const reduced = useReducedMotion();
  const [wish, setWish] = useState(null);
  const { scrollYProgress } = useScroll({ target: section, offset: ["start end", "start 0.3"] });
  const dome = useTransform(scrollYProgress, [0, 1], [1, 0]);
  const asks = (n) => ({ onPointerEnter: () => setWish(n), onPointerLeave: () => setWish(null), onFocus: () => setWish(n), onBlur: () => setWish(null) });

  return (
    <section ref={section} data-header="dark" className="lp-night relative">
      {!reduced && (
        <m.svg aria-hidden="true" viewBox="0 0 100 10" preserveAspectRatio="none" style={{ scaleY: dome }} className="lp-dome">
          <path d="M0 10C22 10 26 0 50 0S78 10 100 10Z" fill="currentColor" />
        </m.svg>
      )}
      <div className="lp-container grid items-center gap-x-10 gap-y-14 overflow-clip py-24 sm:py-28 lg:grid-cols-[minmax(0,13fr)_minmax(0,8fr)]">
        <div>
          <SplitHeading className="lp-h2 lp-h2-last" lines={["Your next great hire", "is one interview away"]} dot />
          <p className="mt-6 max-w-[34rem] text-balance text-[18px] leading-[1.5]">
            Set up a role in minutes and let IntelliHire run the first rounds, or start practising for the interview you want.
          </p>
          <div className="mt-12 flex flex-col gap-3 sm:flex-row">
            <PillButton to="/register?role=company" arrow ink {...asks(HIRE)}>Start hiring</PillButton>
            <PillButton to="/register?role=individual" ink className="lp-btn-line" {...asks(INTERVIEW)}>Practise free</PillButton>
          </div>
        </div>
        <Dust wish={wish} />
      </div>
    </section>
  );
}
