import { useState } from "react";
import PauseButton from "./PauseButton";
import PillButton from "./PillButton";
import PinnedSteps, { StepBar } from "./PinnedSteps";
import SplitHeading from "./motion/SplitHeading";
import Diagram from "./pipeline/Diagram";
import { STEPS } from "./pipeline/steps";
import SectionPill from "./SectionPill";
import useInView from "@/hooks/useInView";

const LINES = ["From job post to offer,", "in six steps"];
const TITLES = STEPS.map((s) => s.title);

const Who = ({ who, className = "" }) => (
  <span className={`pipe-who ${className}`} data-who={who}>
    <span className="sr-only">Done by </span>{who}
  </span>
);
const Start = ({ className }) => <PillButton to="/register?role=company" arrow className={className}>Set up your first role</PillButton>;

/** The title's words come up out of their line once `on`. */
const Rising = ({ children }) => children.split(" ").map((word, n) => (
  <span key={n} className="lp-up"><span style={{ "--i": n }}>{`${word} `}</span></span>
));

function Step({ index }) {
  const [ref, inView] = useInView({ threshold: 0.35 });
  const [box, near] = useInView({ threshold: 0.2, once: false });
  const { who, title, desc } = STEPS[index];
  return (
    <li ref={ref} className="grid items-center gap-6 border-t border-[var(--line-strong)] pt-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-10">
      <div>
        <p className="flex items-center gap-3 text-[15px] tabular-nums text-ink">{String(index + 1).padStart(2, "0")}<Who who={who} /></p>
        <h3 className="mt-4 text-[28px] font-medium leading-[1.1] tracking-[-0.03em] text-ink">{title}</h3>
        <p className="mt-2 text-[17px] leading-[1.5]">{desc}</p>
      </div>
      <div ref={box} className="lp-stage" data-play={inView}><Diagram steps={[STEPS[index]]} shown={inView} playing={near} /></div>
    </li>
  );
}

const Plain = () => (
  <div className="lp-container">
    <SectionPill className="mb-6">How it works</SectionPill>
    <SplitHeading className="lp-h2" lines={LINES} dot />
    <ol className="mt-12 grid gap-12">{STEPS.map((s, n) => <Step key={s.title} index={n} />)}</ol>
    <Start className="mt-12" />
  </div>
);

function Held({ step, goTo }) {
  const [box, near] = useInView({ threshold: 0.2, once: false });
  const [paused, setPaused] = useState(false);
  return (
    <div ref={box} className="lp-container grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)_auto] items-center gap-10 xl:gap-14">
      <div className="flex h-[min(38rem,calc(100svh-7rem))] flex-col items-start">
        <SectionPill className="mb-6">How it works</SectionPill>
        <SplitHeading className="lp-h2 lp-h2-side" lines={["From job post", "to offer, in", "six steps"]} dot />
        <ol className="mt-auto grid w-full">
          {STEPS.map(({ who, title, desc }, n) => (
            <li key={title} data-on={n === step} className="lp-swap">
              <Who who={who} />
              <h3 className="mt-4 text-[32px] font-medium leading-[1.1] tracking-[-0.03em] text-ink"><Rising>{title}</Rising></h3>
              <p className="mt-3 max-w-[27rem] text-[18px] leading-[1.5]">{desc}</p>
            </li>
          ))}
        </ol>
        <Start className="mt-8" />
      </div>
      <Diagram steps={STEPS} step={step} shown={near} playing={near && !paused} />
      <div className="flex flex-col items-end gap-6">
        <StepBar steps={TITLES} step={step} onStep={goTo} label="Steps" vertical />
        <PauseButton paused={paused} onToggle={() => setPaused((v) => !v)} what="the drops" />
      </div>
    </div>
  );
}

export default function PipelineSection() {
  return <PinnedSteps id="how-it-works" count={STEPS.length} screens={0.6} Held={Held} Plain={Plain} />;
}
