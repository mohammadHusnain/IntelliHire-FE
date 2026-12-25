import useInView from "@/hooks/useInView";
import ScrubStatement from "./motion/ScrubStatement";
import SectionPill from "./SectionPill";
import { Draw, GREY, INK, ORANGE } from "./worksamples/kit";
import { at } from "./panels/at";

// Four small drawings, 64 by 48, in the same hand as the work samples.
const Switch = () => (
  <>
    <rect x="5" y="10" width="54" height="28" rx="14" fill="none" stroke={INK} strokeWidth="2" />
    <circle cx="45" cy="24" r="8" fill={ORANGE} className="ws-go" style={{ "--x": "-26px", ...at(250) }} />
  </>
);
const Scales = () => (
  <>
    <Draw d="M32 6v36M22 42h20M10 14h44" />
    <Draw d="M4 28a6 6 0 0 0 12 0zM10 14L4 28M10 14l6 14" at={200} />
    <Draw d="M48 28a6 6 0 0 0 12 0zM54 14l-6 14M54 14l6 14" at={200} />
  </>
);
const Opened = () => (
  <>
    <circle cx="20" cy="24" r="15" fill="none" stroke={GREY} strokeWidth="4" />
    <Draw d="M20 9a15 15 0 1 1-14.3 10.4" stroke={ORANGE} strokeWidth="4" />
    {[12, 24, 36].map((y, n) => <Draw key={y} d={`M44 ${y}h${[16, 11, 14][n]}`} at={300 + n * 120} />)}
  </>
);
const Clock = () => (
  <>
    <circle cx="32" cy="24" r="19" fill="none" stroke={INK} strokeWidth="2" />
    <Draw d="M32 24V12" at={200} />
    <Draw d="M32 24l8 5" stroke={ORANGE} at={400} />
  </>
);

const PRINCIPLES = [
  { Mark: Switch, title: "Human in control", desc: "AI recommends. Recruiters review, override and decide." },
  { Mark: Scales, title: "Consistent evaluation", desc: "Every candidate answers comparable questions, scored on the same criteria." },
  { Mark: Opened, title: "Explainable scores", desc: "Reports show why a candidate scored as they did, not just a number." },
  { Mark: Clock, title: "Candidate respect", desc: "Interviews on their own time, with feedback instead of silence." },
];

export default function PrinciplesBand() {
  const [ref, inView] = useInView({ threshold: 0.3 });
  return (
    <section className="bg-[var(--panel)] py-24 sm:py-36">
      <div className="lp-container">
        <div className="flex flex-col items-center text-center">
          <SectionPill className="mb-8">Our principle</SectionPill>
          <ScrubStatement className="lp-statement" lines={["AI assists.", "People decide"]} />
          <p className="mt-8 max-w-[34rem] text-balance text-[18px] leading-[1.5]">IntelliHire is built to remove the repetitive work from hiring, never the judgement.</p>
        </div>
        <ul ref={ref} data-play={inView} className="lp-stage mt-20 grid sm:mt-28 sm:grid-cols-2">
          {PRINCIPLES.map(({ Mark, title, desc }) => (
            <li key={title} className="lp-quarter flex gap-6 border-[var(--line-strong)] py-8 sm:p-10">
              <svg viewBox="0 0 64 48" aria-hidden="true" className="h-12 w-16 shrink-0"><Mark /></svg>
              <div>
                <h3 className="text-[24px] font-medium leading-[1.2] tracking-[-0.02em] text-ink">{title}</h3>
                <p className="mt-2 max-w-[24rem] text-[17px] leading-[1.5]">{desc}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
