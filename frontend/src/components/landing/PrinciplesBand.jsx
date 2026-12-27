import { useRef, useState } from "react";
import { DIMENSION_LABEL } from "@/lib/interview/evaluate";
import { prefersStill } from "@/lib/liquid";
import useInView from "@/hooks/useInView";
import Photo from "./Photo";
import SectionPill from "./SectionPill";
import { Counted } from "./motion/Count";
import { Dial } from "./panels/parts";
import { at } from "./panels/at";
import { OVERALL, ROUNDS } from "./panels/sampleHire";
import { SAMPLE_REPORT } from "./sampleReport";
import flyDrop from "./principle/flyDrop";
import "./principle/principle.css";

/** The logo mark, traced from logo-mark.png on its own 256 grid, so it stays sharp at full height. Its dot can leave: `away`. */
const Mark = ({ dot, away }) => (
  <svg viewBox="103 40 50 175" aria-hidden="true" data-away={away} className="pr-mark">
    <path d="M112.2 100.6L141 86Q143 85.2 148.2 85.2V182C148.2 195 133 209 105.6 212.4C114.5 207 120 197 120 186V110C120 104 118 101.4 112.2 100.6Z" fill="var(--black)" />
    <circle ref={dot} cx="131.5" cy="61" r="18.5" fill="var(--orange)" className="pr-dot" />
  </svg>
);

const [cv, screening, technical] = ROUNDS.map((round) => round.score);
const WORK = [
  ["Read the CV", `${cv}% match`],
  ["Ran two interviews", `${screening} and ${technical}`],
  ["Wrote the report", `${OVERALL} overall`],
];
const CHOICES = [
  { label: "Invite", after: "You agreed. Now it is a decision." },
  { label: "Not yet", after: "You overruled the AI. Your call stands." },
];

const clock = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** The interview slides out of office hours to the time that suits the candidate. Any other time does as well: drag it. */
function OwnTime() {
  const [time, setTime] = useState(21 * 60 + 40);
  const text = `Sunday, ${clock(time)}`;
  return (
    <div className="pr-day" style={{ "--day": time / 1440 }}>
      <span aria-hidden="true" className="pr-day-office">Office hours</span>
      <span aria-hidden="true" className="pr-day-now"><span className="ws-go" style={{ "--x": "-52cqw" }}><i /><b>{text}</b></span></span>
      <input type="range" min={0} max={1430} step={10} value={time} onChange={(e) => setTime(Number(e.target.value))} aria-label="Pick a time for the interview" aria-valuetext={text} />
    </div>
  );
}

/** Three candidates, five questions: every question goes to all of them. */
const SameQuestions = () => (
  <div className="pr-asks" aria-hidden="true">
    <span className="pr-asks-who">{["A", "B", "C"].map((who) => <span key={who}>Candidate {who}</span>)}</span>
    {[0, 1, 2, 3, 4].map((n) => (
      <span key={n} className="pr-ask ws-ring" style={at(n * 170)}>
        {[0, 1, 2].map((row) => <i key={row} className="ws-ask" style={at(n * 170 + 90 + row * 60)} />)}
      </span>
    ))}
  </div>
);

const Reasons = () => (
  <div className="flex items-center gap-5" aria-hidden="true">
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

const OTHERS = [
  { Show: OwnTime, title: "Candidate respect", desc: "Interviews on their own time, with feedback instead of silence." },
  { Show: SameQuestions, title: "Consistent evaluation", desc: "Every candidate answers comparable questions, scored on the same criteria." },
  { Show: Reasons, title: "Explainable scores", desc: "Reports show why a candidate scored as they did, not just a number." },
];

function Other({ Show, title, desc }) {
  const [ref, inView] = useInView({ threshold: 0.5 });
  return (
    <li ref={ref} data-play={inView} className="pr-other lp-stage">
      <div className="pr-show"><Show /></div>
      <h3 className="pr-title">{title}</h3>
      <p className="mt-1.5 text-[16px] leading-[1.5]">{desc}</p>
    </li>
  );
}

/**
 * The principle as a sentence in two halves, the AI's and yours. Its full stop is an empty ring until somebody decides:
 * then the dot of the logo leaves the AI's half, flies over and becomes it.
 */
export default function PrinciplesBand() {
  const [halves, inView] = useInView({ threshold: 0.3 });
  const dot = useRef(null);
  const stop = useRef(null);
  const drop = useRef(null);
  const [choice, setChoice] = useState(null);
  const [away, setAway] = useState(false);
  const [decided, setDecided] = useState(false);

  const choose = (one) => {
    setChoice(one);
    const from = dot.current.getBoundingClientRect(); // before it is hidden
    setAway(!prefersStill());
    flyDrop(drop.current, from, stop.current).then((landed) => {
      if (!landed) return; // somebody decided again while it flew
      setDecided(true);
      setAway(false);
    });
  };

  return (
    <section className="bg-[var(--panel)] py-20 sm:py-28">
      <div className="lp-container">
        <h2 className="sr-only">AI assists. People decide</h2>
        <div ref={halves} data-play={inView} className="pr-halves lp-stage">
          <div className="pr-half pr-ai">
            <div className="flex flex-col items-start justify-between gap-8">
              <SectionPill>Our principle</SectionPill>
              <div className="pr-work">
                <Mark dot={dot} away={away} />
                <div className="min-w-0">
                  <p role="status" className="pr-says">{choice?.after ?? "The AI says invite. It waits for you."}</p>
                  <ul className="mt-5">
                    {WORK.map(([done, result], n) => (
                      <li key={done} className="pr-done"><span className="ws-in" style={at(200 + n * 420)}>{done}</span><b className="ws-in" style={at(400 + n * 420)}><Counted at={400 + n * 420}>{result}</Counted></b></li>
                    ))}
                  </ul>
                  <p className="mt-3 text-[13px] leading-none">Sample data</p>
                </div>
              </div>
            </div>
            <p aria-hidden="true" className="pr-words">AI assists.</p>
            <p className="max-w-[26rem] text-[17px] leading-[1.5]">IntelliHire is built to remove the repetitive work from hiring, never the judgement.</p>
          </div>

          <div className="pr-half pr-people">
            <Photo name="team" alt="Two people of a hiring team in conversation at a table" sizes="(min-width: 64rem) 47rem, 100vw" className="pr-photo" />
            <p aria-hidden="true" className="pr-words">People decide<span ref={stop} data-stop data-decided={decided} className="pr-stop" /></p>
            <div className="pr-foot">
              <div>
                <h3 className="text-[17px] font-medium leading-[1.5] text-white">Human in control</h3>
                <p className="text-[17px] leading-[1.5]">AI recommends. Recruiters review, override and decide.</p>
              </div>
              <div role="group" aria-label="Your decision" className="pr-choices">
                {CHOICES.map((one) => (
                  <button key={one.label} type="button" aria-pressed={choice === one} onClick={() => choose(one)} className="pr-choice">{one.label}</button>
                ))}
              </div>
            </div>
          </div>
          <span ref={drop} aria-hidden="true" className="pr-drop" />
        </div>
        <ul className="pr-others">{OTHERS.map((one) => <Other key={one.title} {...one} />)}</ul>
      </div>
    </section>
  );
}
