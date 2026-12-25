import useInView from "@/hooks/useInView";
import SplitHeading from "./motion/SplitHeading";
import PillButton from "./PillButton";
import { at } from "./panels/at";

// The CV raised in the hero, once more, as lines only.
const LINES = ["M20 4h260a16 16 0 0 1 16 16v372a16 16 0 0 1-16 16H20a16 16 0 0 1-16-16V20A16 16 0 0 1 20 4z", "M132 62h112", "M132 90h72", "M40 164h220", "M40 200h196", "M40 236h212", "M40 292h84", "M40 328h204", "M40 364h168"];

export default function FinalCta() {
  const [ref, inView] = useInView({ threshold: 0.35 });
  return (
    <section ref={ref} data-header="dark" className="lp-night relative overflow-hidden py-24 sm:py-36">
      <svg viewBox="0 0 300 412" aria-hidden="true" fill="none" strokeLinecap="round" strokeWidth="2" data-play={inView} className="lp-stage lp-last-cv">
        {LINES.map((d, n) => <path key={d} d={d} pathLength="1" stroke="currentColor" className="ws-draw" style={{ animationDuration: n ? "700ms" : "1800ms", ...at(n * 140) }} />)}
        <circle cx="72" cy="76" r="32" pathLength="1" stroke="var(--orange)" className="ws-draw" style={at(400)} />
      </svg>
      <div className="lp-container relative">
        <SplitHeading className="lp-h2" lines={["Your next great hire", "is one interview away"]} dot />
        <p className="mt-6 max-w-[34rem] text-balance text-[18px] leading-[1.5]">
          Set up a role in minutes and let IntelliHire run the first rounds, or start practising for the interview you want.
        </p>
        <div className="mt-12 flex flex-col gap-3 sm:flex-row">
          <PillButton to="/register?role=company" arrow>Start hiring</PillButton>
          <PillButton to="/register?role=individual" className="lp-btn-line">Practise free</PillButton>
        </div>
      </div>
    </section>
  );
}
