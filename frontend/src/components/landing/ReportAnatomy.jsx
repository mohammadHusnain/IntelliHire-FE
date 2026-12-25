import { useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, Check } from "lucide-react";
import PillButton from "./PillButton";
import PinnedSteps, { StepBar } from "./PinnedSteps";
import ProductPanel from "./ProductPanel";
import SectionPill from "./SectionPill";
import SplitHeading from "./motion/SplitHeading";
import { Dial, Meter, WindowBar } from "./panels/parts";
import { at } from "./panels/at";
import { SAMPLE_REPORT as REPORT } from "./sampleReport";
import { DIMENSION_LABEL } from "@/lib/interview/evaluate";

const Mark = ({ children }) => <span className="lp-mark">{children}</span>;

const Overall = () => (
  <>
    <WindowBar title="Practice report">6 answers</WindowBar>
    <div className="flex items-center gap-6 px-5 py-6">
      <Dial value={REPORT.overall} size={112} />
      <p className="text-[14px] leading-[1.5]">
        <span className="block text-[26px] font-medium leading-tight tracking-[-0.02em] text-ink">{REPORT.verdict.label}</span>
        <Mark>{REPORT.verdict.text}</Mark>
      </p>
    </div>
  </>
);

const Skills = () => (
  <dl className="space-y-4 px-5 py-6 text-[14px]">
    {Object.entries(REPORT.breakdown).map(([key, value], n) => (
      <div key={key} className="grid grid-cols-[8.5rem_minmax(0,1fr)_2rem] items-center gap-4">
        <dt className="text-ink">{DIMENSION_LABEL[key]}</dt>
        <dd><Meter value={value} delay={150 + n * 120} /></dd>
        <dd className="text-right font-medium tabular-nums text-ink">{value}</dd>
      </div>
    ))}
  </dl>
);

const Structure = () => (
  <div className="grid grid-cols-2 divide-x divide-[var(--line)]">
    {[["Answers with situation, action and result", REPORT.stats.starFull], ["Answers backed by numbers", REPORT.stats.quantifiedCount]].map(([label, count], side) => (
      <div key={label} className="px-5 py-6">
        <p className="text-[36px] font-medium leading-none tracking-[-0.03em] text-ink">
          {count}<span className="text-[17px] tracking-normal text-[var(--grey-500)]"> of {REPORT.stats.answered}</span>
        </p>
        <p className="mt-3 flex gap-1">
          {Array.from({ length: REPORT.stats.answered }, (_, n) => (
            <span key={n} className={`ws-in h-1.5 flex-1 rounded-full ${n < count ? "bg-ink" : "bg-[var(--line)]"}`} style={at(150 + side * 300 + n * 70)} />
          ))}
        </p>
        <p className="mt-3 text-[14px] leading-[1.4]">{label}</p>
      </div>
    ))}
  </div>
);

const NOTES = [
  ...REPORT.strengths.slice(0, 2).map((text) => ({ text, Icon: Check })),
  ...REPORT.focus.slice(0, 1).map((text) => ({ text, Icon: ArrowUpRight, focus: true })),
];
const Notes = () => (
  <ul className="space-y-3 px-5 py-6 text-[14px] leading-[1.5] text-ink">
    {NOTES.map(({ text, Icon, focus }) => (
      <li key={text} className="flex gap-3">
        <span className={`mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-ink ${focus ? "bg-[var(--orange)]" : "bg-[var(--panel)]"}`}>
          <Icon size={13} strokeWidth={2} />
        </span>
        <span>{focus ? <Mark>{text}</Mark> : text}</span>
      </li>
    ))}
  </ul>
);

const Plan = () => (
  <div className="px-5 py-6 text-[14px]">
    <p className="text-[var(--grey-500)]">Before the next attempt</p>
    <ol className="mt-3 divide-y divide-[var(--line)] border-t border-[var(--line)] leading-[1.45] text-ink">
      {REPORT.recommendations.slice(0, 3).map((text, n) => (
        <li key={text} className="grid grid-cols-[1.5rem_minmax(0,1fr)] py-3">
          <span className="tabular-nums text-[var(--grey-500)]">{n + 1}</span>
          {text}
        </li>
      ))}
    </ol>
  </div>
);

const STEPS = [
  { title: "A score you can explain", desc: "One overall score and a plain-language verdict, built from every answer in the session.", Part: Overall },
  { title: "Four skill dimensions", desc: "Communication, answer structure, confidence and technical relevance are scored separately, so you know what to work on.", Part: Skills },
  { title: "Structure, checked", desc: "Each answer is checked for situation, action and result, and for numbers that back the claim up.", Part: Structure },
  { title: "Strengths and focus areas", desc: "Specific observations about what worked and what to sharpen, tied to your own answers.", Part: Notes },
  { title: "A plan for the next attempt", desc: "Concrete actions to take before you retake the interview and compare your breakdown.", Part: Plan },
];
const TITLES = STEPS.map((s) => s.title);
const PAPER_LABEL = `A practice report: overall ${REPORT.overall}, ${REPORT.verdict.label}. ${Object.entries(REPORT.breakdown).map(([k, v]) => `${DIMENSION_LABEL[k]} ${v}`).join(", ")}.`;

/** One long report, and a camera that moves in on the part being explained. The report itself never changes. */
function Camera({ step }) {
  const box = useRef(null);
  const paper = useRef(null);
  const [shot, setShot] = useState();

  useLayoutEffect(() => {
    const frame = () => {
      const { clientWidth: w, clientHeight: h } = box.current;
      const width = paper.current.offsetWidth;
      const part = paper.current.children[step];
      const scale = Math.min(1.6, (w * 0.88) / width, (h * 0.72) / part.offsetHeight);
      setShot(`translate(${w / 2 - (scale * width) / 2}px, ${h / 2 - scale * (part.offsetTop + part.offsetHeight / 2)}px) scale(${scale})`);
    };
    frame();
    const watch = new ResizeObserver(frame);
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [step]);

  return (
    <div ref={box} role="img" aria-label={`${PAPER_LABEL} Sample data.`} className="relative h-[min(44rem,calc(100svh-7rem))] overflow-hidden rounded-[12px] bg-[var(--panel)]">
      <div ref={paper} aria-hidden="true" className="lp-window lp-camera" style={{ transform: shot }}>
        {STEPS.map(({ title, Part }, n) => (
          <div key={title} data-play={n <= step} data-on={n === step} className="lp-stage lp-report-part">
            <Part />
          </div>
        ))}
      </div>
      <p className="lp-panel-note" aria-hidden="true">Sample data</p>
    </div>
  );
}

const Heading = ({ className = "" }) => (
  <>
    <SectionPill className="mb-6">Report</SectionPill>
    <SplitHeading className={`lp-h2 ${className}`} lines={["Know exactly", "where you stand"]} dot />
  </>
);
const Try = ({ className }) => <PillButton to="/register?role=individual" arrow className={className}>See this in your own interview</PillButton>;

const Plain = () => (
  <div className="lp-container">
    <Heading />
    <ol className="mt-10 grid gap-10 sm:gap-14">
      {STEPS.map(({ title, desc, Part }) => (
        <li key={title} className="grid items-center gap-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-10">
          <div>
            <h3 className="text-[24px] font-medium leading-[1.15] tracking-[-0.02em] text-ink sm:text-[28px]">{title}</h3>
            <p className="mt-2 text-[17px] leading-[1.5]">{desc}</p>
          </div>
          <ProductPanel label={title}><Part /></ProductPanel>
        </li>
      ))}
    </ol>
    <Try className="mt-10" />
  </div>
);

const Held = ({ step, goTo }) => (
  <div className="lp-container grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-stretch gap-14">
    <div className="flex flex-col items-start">
      <Heading className="lp-h2-side" />
      <ol className="mt-auto grid w-full pt-8">
        {STEPS.map(({ title, desc }, n) => (
          <li key={title} data-on={n === step} className="lp-swap max-w-[30rem]">
            <h3 className="text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-ink">{title}</h3>
            <p className="mt-2 text-[18px] leading-[1.5]">{desc}</p>
          </li>
        ))}
      </ol>
      <StepBar steps={TITLES} step={step} onStep={goTo} label="Parts of the report" className="mt-8" />
      <Try className="mt-8" />
    </div>
    <Camera step={step} />
  </div>
);

export default function ReportAnatomy() {
  return <PinnedSteps id="report" count={STEPS.length} screens={0.4} Held={Held} Plain={Plain} />;
}
