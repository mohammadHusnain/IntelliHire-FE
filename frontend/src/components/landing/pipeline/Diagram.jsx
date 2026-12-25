import { User } from "lucide-react";
import mark from "@/assets/logo/logo-mark.png";
import { at } from "../panels/at";

/** A line from the middle to a thing, bowed a little, drawn in the direction its dots run. */
function route([x, y, way]) {
  const bend = `${50 + (x - 50) * 0.35} ${y + (50 - y) * 0.15}`;
  return way === "in" ? `M${x} ${y}Q${bend} 50 50` : `M50 50Q${bend} ${x} ${y}`;
}

/** What stands around the centre in one step. `play` runs it from the start. */
const Around = ({ things, on = true, play }) => (
  <div className={`pipe-layer ${play ? "ws-play" : ""}`} data-on={on}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" strokeLinecap="round" className="absolute inset-0 h-full w-full overflow-visible">
      {things.map((thing) => (
        <g key={`${thing[0]}-${thing[1]}`}>
          <path d={route(thing)} stroke="var(--line-strong)" vectorEffect="non-scaling-stroke" />
          <path d={route(thing)} className="ws-flow" stroke="var(--orange)" strokeWidth="6" strokeDasharray="0.1 44" vectorEffect="non-scaling-stroke" />
        </g>
      ))}
    </svg>
    {things.map(([x, y, , what], n) => (
      <div key={`${x}-${y}`} className="pipe-thing" style={{ left: `${x}%`, top: `${y}%`, translate: `-${x}% -${y}%` }}>
        <div className="ws-in" style={at(120 + n * 110)}>{what}</div>
      </div>
    ))}
  </div>
);

/** The middle: IntelliHire at work, or resting behind the person who decides. */
const Centre = ({ decides }) => (
  <div className="pipe-centre" data-decides={decides}>
    <span className="pipe-mark"><img src={mark} alt="" width={64} height={64} loading="lazy" /></span>
    <span className="pipe-person"><User size={40} strokeWidth={1.5} /></span>
  </div>
);

/** One picture. Given every step, it keeps the centre still and changes only what stands around it. */
export default function Diagram({ steps, step = 0, className = "" }) {
  return (
    <div className={`pipe ${className}`} aria-hidden="true">
      {steps.map((s, n) => <Around key={s.title} things={s.things} on={n === step} play={steps.length > 1 && n === step} />)}
      <Centre decides={!!steps[step].decides} />
      <span className="pipe-note">Sample data</span>
    </div>
  );
}
