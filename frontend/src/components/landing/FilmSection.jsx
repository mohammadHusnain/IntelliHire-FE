import { useEffect, useRef, useState } from "react";
import { m, useScroll, useTransform } from "motion/react";
import ProductFilm from "./ProductFilm";
import SectionPill from "./SectionPill";
import SplitHeading from "./motion/SplitHeading";
import AnimatedUnderline from "./motion/AnimatedUnderline";
import useMedia, { ROOM_TO_PIN } from "@/hooks/useMedia";
import useSectionNav from "@/hooks/useSectionNav";
import { scrollPageTo } from "@/lib/smoothScroll";

const LINES = ["One role,", "filled"];

function Words({ className = "" }) {
  const go = useSectionNav();
  return (
    <div className={className}>
      <SectionPill className="mb-5">In 30 seconds</SectionPill>
      <p className="max-w-[26rem] text-balance text-[18px] leading-[1.5]">The whole of IntelliHire in one short film: from the job post to the decision a person makes.</p>
      <AnimatedUnderline to="/#how-it-works" onClick={(e) => { e.preventDefault(); go("how-it-works"); }} className="mt-4 py-0.5 text-[17px]">See how it works</AnimatedUnderline>
    </div>
  );
}

/** The film fills the screen, then shrinks into the free corner above the words while the reader scrolls. */
function Shrinking() {
  const track = useRef(null);
  const film = useRef(null);
  const slot = useRef(null);
  const [end, setEnd] = useState({ x: 0, y: 0, scale: 0.3 });
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });

  useEffect(() => {
    // Offsets, not rectangles: the film may already be part of the way there.
    const measure = () => {
      if (!film.current || !slot.current) return; // the page was left: the observer reports that too
      const middle = (el) => [el.offsetLeft + el.offsetWidth / 2, el.offsetTop + el.offsetHeight / 2];
      const [from, to] = [middle(film.current), middle(slot.current)];
      setEnd({ x: slot.current.offsetParent.offsetLeft + to[0] - from[0], y: to[1] - from[1], scale: slot.current.offsetWidth / film.current.offsetWidth });
    };
    // The observer also reports once at the start, after the browser has laid the page out by itself.
    const watch = new ResizeObserver(measure);
    watch.observe(film.current);
    watch.observe(slot.current);
    return () => watch.disconnect();
  }, []);

  const travel = useTransform(scrollYProgress, [0.12, 0.72], [0, 1], { ease: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2) });
  const unscale = useTransform(travel, (t) => 1 / (1 + t * (end.scale - 1))); // keeps the pause button its real size
  const x = useTransform(travel, (t) => t * end.x);
  const y = useTransform(travel, (t) => t * end.y);
  const scale = useTransform(travel, (t) => 1 + t * (end.scale - 1));
  const rise = useTransform(scrollYProgress, [0.4, 0.76], [120, 0]);
  const show = useTransform(scrollYProgress, [0.4, 0.62], [0, 1]);

  // The link in the words can be reached with Tab while they are still hidden behind the film.
  const uncover = (e) => {
    if (show.get() === 1 || !e.target.matches(":focus-visible")) return;
    scrollPageTo(track.current.getBoundingClientRect().bottom + window.scrollY - window.innerHeight, "instant");
  };

  return (
    <section ref={track} id="film" className="relative h-[260svh]">
      <div className="lp-film-stage">
        <m.div className="lp-film-words" style={{ y: rise, opacity: show }} onFocus={uncover}>
          <Words className="self-end" />
          <div ref={slot} className="aspect-video w-[min(30vw,27rem)]" />
          <h2 className="lp-giant">
            {LINES.map((line, n) => <span key={line} className="block">{line}{n > 0 && <span aria-hidden className="lp-dot" />}</span>)}
          </h2>
        </m.div>
        <m.div ref={film} className="lp-film-big" style={{ x, y, scale, "--unscale": unscale }}>
          <ProductFilm />
        </m.div>
      </div>
    </section>
  );
}

export default function FilmSection() {
  if (useMedia(ROOM_TO_PIN)) return <Shrinking />;
  return (
    <section id="film" className="lp-container py-20 sm:py-28">
      <ProductFilm />
      <SplitHeading className="lp-giant mt-12" lines={LINES} dot />
      <Words className="mt-6" />
    </section>
  );
}
