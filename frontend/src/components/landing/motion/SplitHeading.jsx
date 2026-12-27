import { Fragment } from "react";
import useInView from "@/hooks/useInView";

/**
 * Heading whose words rise out of a mask one after another, each turning straight as it lands.
 * `lines` are the visual lines; `trigger="mount"` plays on load, "view" when scrolled to; `dot` ends it with the orange dot.
 */
export default function SplitHeading({ as: Tag = "h2", lines, trigger = "view", dot = false, className = "" }) {
  const [ref, inView] = useInView({ threshold: 0.4 });
  const words = lines.map((line) => line.split(" "));
  const total = words.flat().length;
  const before = words.map((_, i) => words.slice(0, i).flat().length);

  return (
    <Tag ref={ref} className={`lp-lines ${className}`} data-play={trigger === "mount" || inView}>
      {words.map((line, l) => (
        <span key={lines[l]} className="lp-line">
          {line.map((word, w) => (
            <Fragment key={`${word}-${w}`}>
              <span className="lp-word" style={{ "--i": before[l] + w }}>{word}</span>
              {before[l] + w < total - 1 && " "}
            </Fragment>
          ))}
          {dot && l === words.length - 1 && <span aria-hidden className="lp-dot" style={{ "--i": total }} />}
        </span>
      ))}
    </Tag>
  );
}
