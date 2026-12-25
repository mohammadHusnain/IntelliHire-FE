import { useEffect, useRef, useState } from "react";
import { DIMENSION_LABEL } from "@/lib/interview/evaluate";
import ScrubLine from "./motion/ScrubLine";
import SectionPill from "./SectionPill";
import { Dial } from "./panels/parts";
import { at } from "./panels/at";
import { SAMPLE_REPORT } from "./sampleReport";
import mountStage from "./principle/stage";
import "./principle/principle.css";

// The logo as lines, traced from logo-mark.png on its own 256 grid. Its dot is drawn apart, because it moves.
const STEM = "M112.2 100.6L141 86Q143 85.2 148.2 85.2V182C148.2 195 133 209 105.6 212.4C114.5 207 120 197 120 186V110C120 104 118 101.4 112.2 100.6Z";

/** The interview slides out of office hours to the time that suits the candidate. */
const OwnTime = () => (
  <div className="pr-day">
    <span className="pr-day-office">Office hours</span>
    <span className="pr-day-now ws-go" style={{ "--x": "-52cqw" }}><b>Sunday, 21:40</b></span>
  </div>
);

/** Three candidates, five questions: every question goes to all of them. */
const SameQuestions = () => (
  <div className="pr-asks">
    <span className="pr-asks-who">{["A", "B", "C"].map((who) => <span key={who}>Candidate {who}</span>)}</span>
    {[0, 1, 2, 3, 4].map((n) => (
      <span key={n} className="pr-ask ws-ring" style={at(n * 170)}>
        {[0, 1, 2].map((row) => <i key={row} className="ws-ask" style={at(n * 170 + 90 + row * 60)} />)}
      </span>
    ))}
  </div>
);

const Reasons = () => (
  <div className="flex items-center gap-5">
    <Dial value={SAMPLE_REPORT.overall} size={84} />
    <span className="grid flex-1 gap-[7px] text-[13px] leading-none text-ink">
      {Object.entries(SAMPLE_REPORT.breakdown).map(([key, value], n) => (
        <span key={key} className="pr-reason">
          {DIMENSION_LABEL[key]}
          <span className="pr-reason-line"><i className="ws-grow" style={{ width: `${value}%`, ...at(300 + n * 110) }} /></span>
        </span>
      ))}
    </span>
  </div>
);

const CHOICES = [
  { label: "Invite", after: "You agreed. Now it is a decision." },
  { label: "Not yet", after: "You overruled the AI. Your call stands." },
];

const Decision = ({ choice, onChoose }) => (
  <div className="grid gap-3">
    <p role="status" className="text-[15px] leading-[1.3] text-ink">{choice?.after ?? "The AI says invite. It waits for you."}</p>
    <div role="group" aria-label="Your decision" className="grid grid-cols-2 gap-2">
      {CHOICES.map((one) => (
        <button key={one.label} type="button" aria-pressed={choice === one} onClick={(e) => onChoose(one, e.currentTarget)} className="pr-choice">{one.label}</button>
      ))}
    </div>
  </div>
);

const PRINCIPLES = [
  { Show: OwnTime, title: "Candidate respect", desc: "Interviews on their own time, with feedback instead of silence." },
  { Show: SameQuestions, title: "Consistent evaluation", desc: "Every candidate answers comparable questions, scored on the same criteria." },
  { Show: Reasons, title: "Explainable scores", desc: "Reports show why a candidate scored as they did, not just a number." },
  { Show: Decision, title: "Human in control", desc: "AI recommends. Recruiters review, override and decide." },
];

/** The principle, acted out: the logo works, then waits. The full stop of "People decide" is empty until somebody does. */
export default function PrinciplesBand() {
  const root = useRef(null);
  const stage = useRef(null);
  const [choice, setChoice] = useState(null);
  const [decided, setDecided] = useState(false);

  useEffect(() => {
    const made = mountStage(root.current);
    stage.current = made;
    const tiles = [...root.current.querySelectorAll("[data-tile]")];
    const watch = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((seen) => {
      seen.filter((s) => s.isIntersecting).forEach((s) => {
        watch.unobserve(s.target);
        made.seen(tiles.indexOf(s.target));
      });
    }, { threshold: 0.55 });
    tiles.forEach((tile, n) => (watch ? watch.observe(tile) : made.seen(n)));
    return () => {
      watch?.disconnect();
      made.destroy();
    };
  }, []);

  const choose = (one, button) => {
    setChoice(one);
    stage.current.decide(button, () => setDecided(true));
  };

  return (
    <section className="overflow-x-clip bg-[var(--panel)] py-20 sm:py-28">
      <div className="lp-container">
        <div ref={root} data-decided={decided} className="pr-stage">
          <svg fill="none" aria-hidden="true" className="pr-under">
            <circle data-ring stroke="var(--line-strong)" />
            <circle data-ring stroke="var(--orange)" strokeWidth="1.5" />
            <path data-draw="routes" stroke="var(--line-strong)" />
            {[0, 1, 2].map((n) => <circle key={n} data-ripple stroke="var(--orange)" strokeWidth="1.5" opacity="0" />)}
            <circle data-draw="point" r="6" fill="var(--orange)" />
            <path data-draw="voice" stroke="var(--orange)" strokeWidth="2.5" strokeLinecap="round" />
            <path data-draw="skin" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="2" paintOrder="stroke" />
            <g data-draw="logo">
              <path d={STEM} fill="var(--black)" />
              <circle data-draw="eye" cx="131.5" cy="61" r="18.5" fill="var(--orange)" />
            </g>
            <path data-draw="dots" fill="var(--orange)" />
          </svg>

          <SectionPill className="pr-pill">Our principle</SectionPill>
          <h2 className="contents">
            <ScrubLine text="AI assists." className="lp-statement pr-one" />{" "}
            <ScrubLine text="People decide" className="lp-statement pr-two">
              <span aria-hidden="true" data-stop data-decided={decided} className="pr-stop" />
            </ScrubLine>
          </h2>
          <div className="pr-text">
            <p className="text-balance text-[18px] leading-[1.5]">IntelliHire is built to remove the repetitive work from hiring, never the judgement.</p>
            <p className="mt-3 text-[13px] text-[var(--grey-500)]">Sample data</p>
          </div>

          <div data-disc aria-hidden="true" className="pr-disc" />
          <ul className="contents">
            {PRINCIPLES.map(({ Show, title, desc }, n) => (
              // `data-play` belongs to the stage from here on: it starts the picture when the card's turn has come.
              <li key={title} data-tile data-play="false" className={`pr-tile pr-tile-${n + 1} lp-stage`} onPointerEnter={(e) => e.pointerType === "mouse" && stage.current.again(n)}>
                <div className="pr-show"><Show choice={choice} onChoose={choose} /></div>
                <h3 className="text-[22px] font-medium leading-[1.2] tracking-[-0.02em] text-ink">{title}</h3>
                <p className="mt-1.5 text-[16px] leading-[1.45]">{desc}</p>
                {n === 3 && <span aria-hidden="true" data-decided={Boolean(choice)} className="pr-wait ws-wait" />}
              </li>
            ))}
          </ul>
          <svg fill="none" aria-hidden="true" className="pr-over"><path data-draw="flight" fill="var(--orange)" /></svg>
        </div>
      </div>
    </section>
  );
}
