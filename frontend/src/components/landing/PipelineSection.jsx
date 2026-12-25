import { useState } from "react";
import { RotateCcw } from "lucide-react";
import logo from "@/assets/logo/logo-light.png";
import useInView from "@/hooks/useInView";
import Photo from "./Photo";
import PillButton from "./PillButton";
import SplitHeading from "./motion/SplitHeading";
import Stairs from "./Stairs";
import { STEPS } from "./pipeline/steps";
import SectionPill from "./SectionPill";
import "./pipeline/relay.css";

// How the line leaves each step on the map: along the lane, or over to the other one. The way back up is drawn by the step it reaches.
// In a list every leg simply goes down to the next step.
const WAY = ["along", "down", "along", "along", "list", "up"];

const BEAT = 720; // ms from one step to the next

/** The hiring process as a relay between two lanes, you above and the AI below. A drop runs the line once when it is seen, and builds the stairs. */
export default function PipelineSection() {
  const [map, inView] = useInView({ threshold: 0.2 });
  const [run, setRun] = useState(1);
  const [listed, setListed] = useState(null);     // the step pointed at in the list
  const [climbed, setClimbed] = useState(null);   // the one pointed at on the stairs

  return (
    <section id="how-it-works" className="py-20 sm:py-28">
      <div className="lp-container">
        <SectionPill className="mb-6">How it works</SectionPill>
        <div className="flex flex-col items-start gap-6 lg:flex-row lg:items-end lg:justify-between">
          <SplitHeading className="lp-h2" lines={["From job post to offer,", "in six steps"]} dot />
          <button type="button" onClick={() => setRun((n) => n + 1)} className="relay-again">
            <RotateCcw size={16} strokeWidth={1.75} aria-hidden />Run it again
          </button>
        </div>

        <div ref={map} data-play={inView} data-pointed={climbed !== null} className="relay lp-stage" style={{ "--beat": `${BEAT}ms` }}>
          <figure className="relay-photo">
            <Photo name="candidate" alt="A candidate with headphones, working on a laptop by a window" sizes="(min-width: 75rem) 22rem, 100vw" className="h-full" />
          </figure>
          <ol key={run} className="contents">
            {STEPS.map(({ who, title, desc, Show }, n) => (
              <li
                key={title}
                data-who={who}
                data-on={climbed === n}
                className={`relay-step relay-${n + 1}`}
                style={{ "--n": n }}
                onPointerEnter={(e) => e.pointerType === "mouse" && setListed(n)}
                onPointerLeave={() => setListed(null)}
              >
                <span aria-hidden="true" data-way={WAY[n]} className="relay-leg"><i /></span>
                <span aria-hidden="true" className="relay-stop">{n + 1}</span>
                <p className="relay-who"><span className="sr-only">Done by </span>{who}</p>
                <div className="relay-show" aria-hidden="true"><Show /></div>
                <div className="relay-text">
                  <h3 className="text-[24px] font-medium leading-[1.15] tracking-[-0.02em] text-ink">{title}</h3>
                  <p className="mt-2 text-[16px] leading-[1.5]">{desc}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="relay-ink">
            <img src={logo} alt="IntelliHire" width={900} height={268} loading="lazy" className="h-8 w-auto self-start" />
            <Stairs run={inView ? run : 0} beat={BEAT} shown={listed ?? climbed} onOver={setClimbed} className="relay-stairs" />
            <p className="relay-said">{climbed === null ? "The AI runs three of the six. The last word is yours." : `${climbed + 1}. ${STEPS[climbed].title}`}</p>
            <PillButton to="/register?role=company" arrow className="relay-start mt-5 self-start">Set up your first role</PillButton>
          </div>
        </div>
        <p className="mt-6 text-[13px] leading-none text-[var(--grey-500)]">Sample data</p>
      </div>
    </section>
  );
}
