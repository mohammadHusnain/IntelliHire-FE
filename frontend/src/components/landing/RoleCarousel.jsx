import { useCallback, useEffect, useRef, useState } from "react";
import { m } from "motion/react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import SplitHeading from "./motion/SplitHeading";
import PauseButton from "./PauseButton";
import RoleCard from "./RoleCard";
import RolePopup from "./RolePopup";
import RoleSlider from "./RoleSlider";
import SectionPill from "./SectionPill";
import useCardRail from "./useCardRail";
import useInView from "@/hooks/useInView";
import useReducedMotion from "@/hooks/useReducedMotion";
import { CAROUSEL_ROLES, sampleQuestions } from "./landingRoles";

const TURN = 5200; // how long one role is live
const DEALT = 1500; // the first one waits until the cards lie in their row

// Each card shows a question written for the role, and no two cards show the same one.
const used = new Set();
const CARDS = CAROUSEL_ROLES.map((role) => {
  const [, ...own] = sampleQuestions(role.name).map((q) => q.text);
  const question = own.find((q) => !used.has(q)) ?? own[0];
  used.add(question);
  return { ...role, question };
});
const NAMES = CARDS.map((c) => c.name);

function ArrowButton({ icon: Icon, ...props }) {
  return (
    <button type="button" className="lp-arrow" {...props}>
      <Icon size={20} strokeWidth={1.75} aria-hidden />
    </button>
  );
}

export default function RoleCarousel() {
  const trigger = useRef(null);
  const [stage, seen] = useInView({ threshold: 0.3 });
  const [around, near] = useInView({ threshold: 0.35, once: false });
  const reduced = useReducedMotion();
  const [live, setLive] = useState(null); // the role being asked now
  const [held, setHeld] = useState(false); // pointed at, or focused
  const [paused, setPaused] = useState(false);
  const [selected, setSelected] = useState(null);

  // Whoever moves the row takes the turn along: the live role is always one that can be read.
  const onSettle = useCallback((first, last) => setLive((n) => (n === null || (n >= first && n <= last) ? n : n < first ? first : last)), []);
  const { rail, edge, page, show, dragged, handlers } = useCardRail(onSettle);

  const running = seen && near && !held && !paused && !selected && !reduced;
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => {
      const next = live === null ? 0 : (live + 1) % CARDS.length;
      setLive(next);
      show(next);
    }, live === null ? DEALT : TURN);
    return () => clearTimeout(timer);
  }, [running, live, show]);

  const hold = { onFocus: () => setHeld(true), onBlur: () => setHeld(false) };
  const go = (n) => {
    setLive(n);
    show(n);
  };
  const open = useCallback((role, el) => {
    if (dragged()) return;
    trigger.current = el;
    setSelected(role);
  }, [dragged]);
  const close = useCallback(() => setSelected(null), []);
  const restoreFocus = useCallback(() => trigger.current?.focus({ preventScroll: true }), []);

  return (
    <section id="roles" ref={around} className="scroll-mt-[72px] overflow-x-clip py-20 sm:py-28">
      <div className="lp-container flex items-end justify-between gap-8">
        <div className="min-w-0">
          <SectionPill className="mb-6">Roles</SectionPill>
          <SplitHeading className="lp-h2" lines={["Every role has", "its own interview"]} dot />
          <p className="mt-6 max-w-[34rem] text-balance text-[18px] leading-[1.5]">
            The questions change with the job. Open a card to see a few samples.
          </p>
        </div>
        <div className="hidden shrink-0 gap-2 sm:flex">
          <ArrowButton icon={ArrowLeft} aria-label="Previous roles" onClick={() => page(-1)} disabled={edge.start} />
          <ArrowButton icon={ArrowRight} aria-label="Next roles" onClick={() => page(1)} disabled={edge.end} />
        </div>
      </div>

      <div ref={stage} data-play={seen} className="lp-deck mt-10 sm:mt-12" {...hold}>
        <m.div layoutScroll ref={rail} {...handlers} onPointerEnter={(e) => setHeld(e.pointerType === "mouse")} onPointerLeave={() => setHeld(false)} className="lp-rail no-scrollbar">
          <ul aria-label="Roles" className="flex w-max select-none items-stretch gap-4">
            {CARDS.map((role, n) => (
              <li key={role.name} style={{ "--n": n }} className="w-[290px] snap-start sm:w-[380px]">
                <RoleCard role={role} n={n} live={n === live} opened={selected === role} onOpen={open} onPoint={setLive} />
              </li>
            ))}
          </ul>
        </m.div>
      </div>

      <div className="lp-container mt-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 sm:mt-8 sm:grid-cols-[17rem_minmax(0,1fr)_auto]">
        <p aria-hidden key={live} className="lp-now truncate text-[17px] font-medium tracking-[-0.01em] text-ink">{NAMES[live ?? 0]}</p>
        <div className="order-last col-span-2 sm:order-none sm:col-span-1" {...hold}><RoleSlider names={NAMES} live={live ?? 0} onChange={go} /></div>
        {!reduced && <PauseButton paused={paused} onToggle={() => setPaused((v) => !v)} what="the roles" />}
      </div>

      <RolePopup role={selected} onClose={close} onExited={restoreFocus} />
    </section>
  );
}
