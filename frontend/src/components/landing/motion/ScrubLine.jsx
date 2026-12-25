import { useRef } from "react";
import { m, useScroll, useTransform } from "motion/react";
import useReducedMotion from "@/hooks/useReducedMotion";

function Word({ progress, from, to, children }) {
  const opacity = useTransform(progress, [from, to], [0.16, 1]);
  return <m.span style={{ opacity }}>{children}</m.span>;
}

/** One line of a big sentence. Its words turn from pale to black as the reader scrolls it up the screen. */
export default function ScrubLine({ text, className = "", children }) {
  const ref = useRef(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 1", "end 0.86"] });
  const words = text.split(" ");
  return (
    <span ref={ref} className={`block ${className}`}>
      {reduced ? text : words.map((word, n) => (
        <Word key={word} progress={scrollYProgress} from={n / words.length} to={(n + 1) / words.length}>{n < words.length - 1 ? `${word} ` : word}</Word>
      ))}
      {children}
    </span>
  );
}
