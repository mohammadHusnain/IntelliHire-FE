import { memo, useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import useInView from "@/hooks/useInView";
import { prefersStill, ticker } from "@/lib/liquid";
import SectionPill from "./SectionPill";
import { clock, LENGTH, TOPICS, topicAt, voicePath } from "./call/script";
import Count from "./motion/Count";
import SplitHeading from "./motion/SplitHeading";
import "./call/call.css";

const FASTER = 20;   // the whole call in nine seconds

// Figures the product itself works with (backend settings and the Free plan), not customer results.
const FACTS = [
  [7, "days to take the call"],
  [5, "practice interviews a day"],
  [50, "free CV analyses a month"],
];

const BUTTON = {
  playing: { Icon: Pause, label: "Pause the call" },
  paused: { Icon: Play, label: "Play the call" },
  over: { Icon: RotateCcw, label: "Play the call again" },
};

/** Both voices, one bar to a second. A phone has room for one bar to three. */
const Voices = memo(function Voices() {
  return [1, 3].map((every) => (
    <svg key={every} viewBox={`0 -44 ${LENGTH} 102`} preserveAspectRatio="none" fill="none" data-every={every} className="call-voices">
      <path d={voicePath(true, every)} className="call-asks" />
      <path d={voicePath(false, every)} className="call-answers" />
    </svg>
  ));
});

/** A sample screening call, played fast: what is said becomes a fact under its topic. Any moment of it can be dragged to. */
function Call() {
  const [stage, inView] = useInView({ threshold: 0.35, once: false });
  const [still] = useState(prefersStill);           // then it stands at its end, with everything written down
  const [second, setSecond] = useState(still ? LENGTH : 0);
  const [playing, setPlaying] = useState(!still);
  const track = useRef(null);
  const exact = useRef(second);
  const now = topicAt(Math.min(second, LENGTH - 1));
  const { Icon, label } = BUTTON[playing ? "playing" : second < LENGTH ? "paused" : "over"];

  const goTo = (at) => {
    exact.current = at;
    track.current.style.setProperty("--t", at / LENGTH);
    setSecond(Math.floor(at));
  };

  // Out of sight it waits.
  useEffect(() => {
    if (!playing || !inView) return;
    const wake = ticker((dt) => {
      goTo(Math.min(LENGTH, exact.current + dt * FASTER));
      if (exact.current < LENGTH) return true;
      setPlaying(false);
      return false;
    });
    wake();
    return wake.stop;
  }, [playing, inView]);

  const toggle = () => {
    if (!playing && second >= LENGTH) goTo(0);
    setPlaying(!playing);
  };

  return (
    <div ref={stage} data-running={playing && inView} className="call">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
        <button type="button" onClick={toggle} aria-label={label} className="lp-round call-button"><Icon size={18} strokeWidth={1.75} aria-hidden /></button>
        <p aria-hidden="true" className="call-clock">{clock(second)}</p>
        <p className="call-key">
          <span data-voice="asks">AI interviewer</span>
          <span data-voice="answers">Candidate</span>
        </p>
      </div>

      <div className="call-body">
        <div ref={track} className="call-track" style={{ "--t": still ? 1 : 0 }} aria-hidden="true">
          <Voices />
          <div className="call-played"><div><Voices /></div></div>
          <div className="call-head"><i /></div>
        </div>
        <ol className="call-topics" style={{ gridTemplateColumns: TOPICS.map((t) => `${t.seconds}fr`).join(" ") }}>
          {TOPICS.map(({ topic, from, known, fact }) => (
            <li key={topic} data-now={topic === now.topic} data-reached={second >= from} data-known={second >= known}>
              <span className="call-topic">{topic}</span>
              <span className="call-fact">{fact}</span>
            </li>
          ))}
        </ol>
        <input
          type="range" min={0} max={LENGTH} step={1} value={second}
          onChange={(e) => { setPlaying(false); goTo(Number(e.target.value)); }}
          aria-label="Moment of the call" aria-valuetext={`${clock(second)}, ${now.topic}`}
        />
      </div>
      <p className="mt-6 text-[13px] leading-none text-[var(--grey-500)]">Sample data, played {FASTER} times faster</p>
    </div>
  );
}

/** How short a first interview is, shown as one whole call, and the three limits people ask about. */
export default function CallSection() {
  const [facts, seen] = useInView({ threshold: 0.6 });
  return (
    <section aria-label="A screening call" className="border-t border-[var(--line)] py-20 sm:py-28">
      <div className="lp-container">
        <SectionPill className="mb-6">Screening call</SectionPill>
        <div className="flex flex-col items-start gap-6 lg:flex-row lg:items-end lg:justify-between">
          <SplitHeading className="lp-h2" lines={["A first interview", "in three minutes"]} dot />
          <p className="max-w-[22rem] text-[18px] leading-[1.5]">The AI asks what your recruiter would ask. You get the answers written down.</p>
        </div>
        <Call />
        <ul ref={facts} data-play={seen} className="call-limits lp-stage">
          {FACTS.map(([figure, words]) => <li key={words}><Count to={figure} className="call-figure" /> <span>{words}</span></li>)}
        </ul>
      </div>
    </section>
  );
}
