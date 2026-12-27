import { useCallback, useEffect, useRef, useState } from "react";
import useInView from "@/hooks/useInView";
import { prefersStill } from "@/lib/liquid";
import Photo from "./Photo";
import PlugStrip from "./PlugStrip";
import SectionPill from "./SectionPill";
import { PLANNED, TOOLS } from "./connect/tools";
import Count from "./motion/Count";
import SplitHeading from "./motion/SplitHeading";
import { at } from "./panels/at";
import { Meter, Spoken, Wave } from "./panels/parts";
import flyDrop from "./principle/flyDrop";
import "./connect/connect.css";

// What a screening interview gives for one answer: a score out of ten, from four criteria.
const SCORE = 9;
const CRITERIA = [["Role fit", 9], ["Clarity", 8], ["Relevance", 9], ["Motivation", 10]];

const SCORED = 2600;              // ms after the section is seen, when the score is there
const FIRST = [0, 1, 2];          // the tools that connect by themselves
const START = SCORED + 1100, EVERY = 950;

/** One answer of an interview, and its score on the way to the tools a team already uses. The visitor switches them on and off. */
export default function ConnectSection() {
  const [stage, inView] = useInView({ threshold: 0.3 });
  const [on, setOn] = useState(() => TOOLS.map(() => false));
  const [last, setLast] = useState(null);       // switched on last
  const [flying, setFlying] = useState(null);   // on, but its dot is still on the way
  const [over, setOver] = useState(null);
  const score = useRef(null);
  const drop = useRef(null);
  const seats = useRef([]);
  const touched = useRef(false);

  const put = useCallback((n, state) => {
    setOn((was) => was.map((one, i) => (i === n ? state : one)));
    setLast((was) => (state ? n : was === n ? null : was));
    if (!state) return;
    setFlying(n);
    flyDrop(drop.current, score.current.getBoundingClientRect(), seats.current[n]).then((landed) => landed && setFlying(null));
  }, []);
  const flip = (n) => { touched.current = true; put(n, !on[n]); };

  // Three connect by themselves once the score is there, unless the visitor was first.
  useEffect(() => {
    if (!inView) return;
    const still = prefersStill();
    const timers = FIRST.map((n, i) => setTimeout(() => touched.current || put(n, true), still ? 0 : START + i * EVERY));
    return () => timers.forEach(clearTimeout);
  }, [inView, put]);

  return (
    <section id="integrations" className="py-20 sm:py-28">
      <div className="lp-container">
        <SectionPill className="mb-6">Integrations</SectionPill>
        <div className="flex flex-col items-start gap-6 lg:flex-row lg:items-end lg:justify-between">
          <SplitHeading className="lp-h2" lines={["From the interview", "to the tools you use"]} dot />
          <p className="max-w-[22rem] text-[18px] leading-[1.5]">A score should not wait in another tab. Switch a tool on and watch it connect.</p>
        </div>

        <div ref={stage} data-play={inView} className="cn-stage lp-stage">
          <Photo name="interview" alt="A smiling candidate during an interview" sizes="(min-width: 64rem) 75rem, (min-width: 40rem) 52rem, 38rem" className="cn-photo" />

          <div className="cn-answer">
            <div className="min-w-0">
              <p className="flex justify-between gap-4 text-[14px] text-[var(--grey-500)]"><span>Screening interview</span><span className="tabular-nums">Answer 1 of 5</span></p>
              <p className="mt-2 text-balance text-[22px] font-medium leading-[1.2] tracking-[-0.015em] text-ink sm:text-[24px]"><Spoken delay={500} pace={80}>Why would you like to work with us?</Spoken></p>
              <p className="mt-4 flex items-center gap-4 text-ink">
                <Wave className="min-w-0 flex-1 justify-between overflow-hidden [&>*]:shrink-0" />
                <span className="shrink-0 text-[14px] tabular-nums text-[var(--grey-500)]"><Count to={48} at={600} /> seconds</span>
              </p>
            </div>
            <div className="cn-result">
              <p className="cn-score">
                <span ref={score} className="cn-ball ws-in" style={at(SCORED - 300)}><Count to={SCORE} at={SCORED} /></span>
                <span className="text-[14px] text-[var(--grey-500)]">out of 10</span>
              </p>
              <dl className="cn-criteria">
                {CRITERIA.map(([name, value], n) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd className="text-right font-medium text-ink"><Count to={value} at={SCORED - 700 + n * 140} /></dd>
                    <dd aria-hidden="true"><Meter value={value * 10} delay={SCORED - 700 + n * 140} /></dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          <div className="cn-tools">
            <div className="cn-head">
              <div>
                <h3 className="text-[24px] font-medium leading-[1.15] tracking-[-0.02em] text-white sm:text-[26px]">Where the score goes</h3>
                {PLANNED && <p className="cn-planned">Planned</p>}
              </div>
              <PlugStrip on={on} last={last} over={over} onOver={setOver} onPick={flip} className="cn-plugs" />
            </div>
            <ul className="cn-list">
              {TOOLS.map(({ name, gets, Logo }, n) => (
                <li key={name} className="ws-in" style={at(200 + n * 90)}>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on[n]}
                    aria-label={name}
                    aria-describedby={`tool-${n}`}
                    data-over={over === n}
                    data-flying={flying === n}
                    className="cn-tool"
                    onClick={() => flip(n)}
                    onPointerEnter={(e) => e.pointerType === "mouse" && setOver(n)}
                    onPointerLeave={() => setOver(null)}
                  >
                    <span aria-hidden="true" className="cn-logo"><Logo /></span>
                    <span className="min-w-0">
                      <span className="block text-[17px] font-medium leading-[1.3] text-ink">{name}</span>
                      <span id={`tool-${n}`} className="block text-balance text-[14px] leading-[1.35] text-[var(--grey-500)]">{gets}</span>
                    </span>
                    <span aria-hidden="true" className="cn-switch"><i /><b ref={(node) => { seats.current[n] = node; }} /></span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <span ref={drop} aria-hidden="true" className="cn-drop" />
        </div>

        <div className="mt-6 flex flex-col gap-3 text-[14px] leading-[1.45] text-[var(--grey-500)] sm:flex-row sm:justify-between sm:gap-8">
          <p className="shrink-0">Sample data</p>
          {PLANNED && <p>These five connections are planned. Today a report leaves as a PDF and your candidates as a CSV file.</p>}
        </div>
      </div>
    </section>
  );
}
