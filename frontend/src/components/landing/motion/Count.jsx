import { at as delay } from "../panels/at";
import "./count.css";

/**
 * A number that counts up from zero once the stage around it (`.lp-stage`) is seen. `at`: how many ms later it starts.
 * The number itself is always in the text and holds its place; only the picture of it, drawn over it by the browser, counts.
 */
export default function Count({ to, at = 0, className = "" }) {
  return <span className={`lp-count ${className}`} style={{ "--to": to, ...delay(at) }}><span>{to}</span></span>;
}

// Every number but the whole it is measured against: 82 in "82/100", 4 in "4 of 6". The two never part at the end of a line.
const FIGURE = /(\d+(?:\/\d+| of \d+)?)/;

/** A sentence whose figures count. */
export function Counted({ children, at = 0 }) {
  return children.split(FIGURE).map((part, n) => {
    if (n % 2 === 0) return part;
    const figure = parseInt(part, 10);
    return <span key={n} className="whitespace-nowrap"><Count to={figure} at={at} />{part.slice(String(figure).length)}</span>;
  });
}
