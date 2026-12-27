import { ROLE_CATEGORIES } from "@/data/rolesData";
import useInView from "@/hooks/useInView";
import { ROLE_COUNT } from "./landingRoles";
import Count from "./motion/Count";
import "./facts.css";

// Each figure is one the product itself works with (backend settings and default plans), not a customer result.
// One row is what lights up together: a few words, and the figure before them.
const SENTENCE = [
  [ROLE_COUNT, "roles in"], [ROLE_CATEGORIES.length, "fields."],
  ["Every applicant"], ["scored in"], [3, "stages:"], ["CV, screening,"], ["technical."],
  [5, "practice"], ["interviews a day,"], [3, "minutes a call."],
  [7, "days to start"], ["an interview."],
  [50, "CV analyses"], ["a month on Free."],
];

function Figure({ value }) {
  const [ref, inView] = useInView({ threshold: 1, rootMargin: "0px 0px -18% 0px" });
  return <span ref={ref} data-play={inView} className="fact-figure lp-stage"><Count to={value} /></span>;
}

/** What the product covers, told as one sentence. It lights up as the page moves, its figures count from zero. */
export default function FactStrip() {
  return (
    <section aria-label="Facts about the product" className="border-y border-[var(--line)] py-20 sm:py-28">
      <div className="lp-container">
        <p className="facts">
          {SENTENCE.map((words, n) => (
            <span key={n} className="fact-words" style={{ "--i": n }}>
              {words.map((part) => (typeof part === "number" ? <Figure key="figure" value={part} /> : ` ${part} `))}
            </span>
          ))}
        </p>
        <p className="mt-10 text-[15px] leading-[1.4]">Facts about the product, not customer results</p>
      </div>
    </section>
  );
}
