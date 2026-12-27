import { useState } from "react";
import { ArrowUpRight, Check } from "lucide-react";
import useInView from "@/hooks/useInView";
import { DIMENSION_LABEL, verdictFor } from "@/lib/interview/evaluate";
import Photo from "./Photo";
import PillButton from "./PillButton";
import SectionPill from "./SectionPill";
import Count, { Counted } from "./motion/Count";
import SplitHeading from "./motion/SplitHeading";
import { at } from "./panels/at";
import { SAMPLE_REPORT as REPORT } from "./sampleReport";
import "./report/report.css";

// What each score is made of, in the words of the scoring itself (lib/interview/evaluate).
const MADE_OF = {
  communication: "How long the answer is, its pace, the length of its sentences and the filler words in it.",
  structure: "Whether an answer gives the situation, the action and the result, and a number to back it up.",
  confidence: "Direct statements about what you did, against phrases like “I think” and “maybe”.",
  technical: "The skills for the role and the technical terms you name.",
};
const SCORES = [
  { name: "Overall", value: REPORT.overall, text: REPORT.verdict.text },
  ...Object.entries(REPORT.breakdown).map(([key, value]) => ({ name: DIMENSION_LABEL[key], value, text: MADE_OF[key] })),
];
// Where the product's own levels begin.
const LEVELS = [0, 55, 70, 85].map((from, n, all) => ({ from, to: all[n + 1] ?? 100, label: verdictFor(from).label }));

// A tick for every point. Every tenth is longer; on a phone only every fifth is shown.
const TICKS = [
  { className: "rp-tick-fine", points: Array.from({ length: 101 }, (_, n) => n).filter((n) => n % 5), from: 6 },
  { points: [5, 15, 25, 35, 45, 55, 65, 75, 85, 95], from: 6 },
  { points: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100], from: 0 },
];

const Ticks = () => (
  <svg viewBox="0 0 100 16" preserveAspectRatio="none" fill="none" stroke="currentColor" shapeRendering="crispEdges">
    {TICKS.map(({ className, points, from }) => <path key={points[0]} className={className} vectorEffect="non-scaling-stroke" d={points.map((x) => `M${x} ${from}V16`).join("")} />)}
  </svg>
);

/**
 * A score from 0 to 100 as a place on a ruler. Number, marker, lit ticks and line all go to `--to` in the same time:
 * from zero when the tile is seen, from the score before when another is picked. Only the digits are redrawn; the rest is moved.
 */
function Scale() {
  const [tile, inView] = useInView({ threshold: 0.25 });
  const [current, setCurrent] = useState(SCORES[0]);
  const [picked, setPicked] = useState(false);
  const level = verdictFor(current.value).label;
  const row = LEVELS.findIndex(({ label }) => label === level);
  const pick = (score) => { setCurrent(score); setPicked(true); };

  return (
    <div ref={tile} data-play={inView} data-picked={picked} className="rp-tile lp-stage" style={{ "--to": current.value, "--row": row }}>
      <div className="rp-score">
        <p className="flex justify-between gap-4 text-[15px]">Practice report, {REPORT.stats.answered} answers<span>Sample data</span></p>
        <div aria-live="polite" className="rp-reading">
          <p className="rp-number"><span className="sr-only">{current.name}: </span><Count to={current.value} /></p>
          <div>
            <p className="rp-level">
              <span className="sr-only">{level}</span>
              <span aria-hidden="true">{LEVELS.map(({ label }) => <b key={label}>{label}</b>)}</span>
            </p>
            <p key={current.name} className="ws-in mt-2 min-h-[3em] max-w-[24rem] text-[17px] leading-[1.5]" style={at(picked ? 0 : 900)}>{current.text}</p>
          </div>
        </div>
        <div role="group" aria-label="Scores in this report" className="rp-scores">
          {SCORES.map((score) => (
            <button key={score.name} type="button" aria-pressed={score === current} onClick={() => pick(score)} className="rp-pick">{score.name}</button>
          ))}
        </div>
      </div>

      <Photo name="video-interview" alt="A candidate at a laptop, in a video interview" sizes="(min-width: 64rem) 36rem, 100vw" className="rp-photo" />

      <div className="rp-ruler" aria-hidden="true">
        <div className="rp-ticks">
          <Ticks />
          <span className="rp-lit"><span><Ticks /></span></span>
          {SCORES.map((score, n) => <span key={score.name} data-on={score === current} className="rp-other ws-in" style={{ left: `${score.value}%`, ...at(1500 + n * 90) }} />)}
          <span className="rp-marker"><i /></span>
        </div>
        <span className="rp-line" />
        <ol className="rp-levels">
          {LEVELS.map(({ from, to, label }) => (
            <li key={label} data-on={label === level} style={{ flexGrow: to - from }}><span className="tabular-nums">{from}</span><b>{label}</b></li>
          ))}
        </ol>
      </div>
    </div>
  );
}

const COUNTS = [
  { label: "answers with situation, action and result", count: REPORT.stats.starFull },
  { label: "answers backed by numbers", count: REPORT.stats.quantifiedCount },
];
const Structure = () => COUNTS.map(({ label, count }, side) => (
  <div key={label}>
    <p className="flex gap-1.5" aria-hidden="true">
      {Array.from({ length: REPORT.stats.answered }, (_, n) => (
        <span key={n} className={`ws-in h-9 flex-1 rounded-[4px] ${n < count ? "bg-ink" : "bg-[var(--line)]"}`} style={at(side * 240 + n * 60)} />
      ))}
    </p>
    <p className="mt-3"><b className="font-medium text-ink"><Count to={count} at={side * 240} /> of {REPORT.stats.answered}</b> {label}</p>
  </div>
));

const NOTES = [
  ...REPORT.strengths.slice(0, 2).map((text) => ({ text, Icon: Check })),
  ...REPORT.focus.slice(0, 1).map((text) => ({ text, Icon: ArrowUpRight, focus: true })),
];
const Notes = () => NOTES.map(({ text, Icon, focus }, n) => (
  <p key={text} className="ws-in flex gap-3" style={at(n * 110)}>
    <span aria-hidden="true" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink ${focus ? "bg-[var(--orange)]" : "bg-[var(--line)]"}`}><Icon size={14} strokeWidth={2} /></span>
    <span><Counted at={n * 110}>{text}</Counted></span>
  </p>
));

const Plan = () => REPORT.recommendations.slice(0, 3).map((text, n) => (
  <p key={text} className="ws-in flex gap-3" style={at(n * 110)}><span className="w-6 shrink-0 text-center font-medium tabular-nums text-ink">{n + 1}</span>{text}</p>
));

const FINDINGS = [
  { title: "Structure, checked", desc: "Every answer is checked for its parts, and for numbers that back the claim up.", Part: Structure },
  { title: "Strengths and focus areas", desc: "What worked and what to sharpen, tied to your own answers.", Part: Notes },
  { title: "A plan for the next attempt", desc: "What to do before you retake the interview and compare.", Part: Plan },
];

function Finding({ title, desc, Part }) {
  const [ref, inView] = useInView({ threshold: 0.4 });
  return (
    <li ref={ref} data-play={inView} className="rp-finding lp-stage">
      <div>
        <h3 className="text-[24px] font-medium leading-[1.15] tracking-[-0.02em] text-ink">{title}</h3>
        <p className="mt-2 max-w-[24rem] text-[16px] leading-[1.5]">{desc}</p>
      </div>
      <div className="rp-parts"><Part /></div>
    </li>
  );
}

export default function ReportAnatomy() {
  return (
    <section id="report" className="py-20 sm:py-28">
      <div className="lp-container">
        <SectionPill className="mb-6">Report</SectionPill>
        <div className="grid items-end gap-6 lg:grid-cols-[minmax(0,1fr)_27rem] lg:gap-14">
          <SplitHeading className="lp-h2" lines={["Know exactly", "where you stand"]} dot />
          <div>
            <p className="text-[18px] leading-[1.5]">One score with a plain verdict, built from every answer you give. Four skills are scored on their own, so you know what to work on.</p>
            <PillButton to="/register?role=individual" arrow className="mt-6">See this in your own interview</PillButton>
          </div>
        </div>
        <Scale />
        <ul className="mt-6 lg:mt-10">{FINDINGS.map((one) => <Finding key={one.title} {...one} />)}</ul>
      </div>
    </section>
  );
}
