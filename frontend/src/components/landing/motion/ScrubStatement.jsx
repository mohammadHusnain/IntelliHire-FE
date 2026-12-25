import { useRef } from "react";
import { m, useScroll, useTransform } from "motion/react";
import useReducedMotion from "@/hooks/useReducedMotion";

function Word({ progress, from, to, children }) {
  const opacity = useTransform(progress, [from, to], [0.16, 1]);
  return <m.span style={{ opacity }}>{children}</m.span>;
}

/** One big sentence whose words turn from pale to black as the reader scrolls it up the screen. */
export default function ScrubStatement({ lines, className = "" }) {
  const ref = useRef(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.5"] });
  const words = lines.map((line) => line.split(" "));
  const total = words.flat().length;
  const before = words.map((_, i) => words.slice(0, i).flat().length);

  return (
    <h2 ref={ref} className={className}>
      {words.map((line, l) => (
        <span key={lines[l]} className="block">
          {line.map((word, w) => {
            const n = before[l] + w;
            const text = n < total - 1 ? `${word} ` : word;
            return reduced ? text : <Word key={word} progress={scrollYProgress} from={n / total} to={(n + 1) / total}>{text}</Word>;
          })}
          {l === lines.length - 1 && <span aria-hidden className="lp-dot" />}
        </span>
      ))}
    </h2>
  );
}
