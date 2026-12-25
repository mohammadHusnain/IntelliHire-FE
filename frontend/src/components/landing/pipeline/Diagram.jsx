import { useEffect, useLayoutEffect, useRef } from "react";
import { User } from "lucide-react";
import mark from "@/assets/logo/logo-mark.png";
import mountHub from "./hub";

/**
 * One picture of the steps. Given every step, it keeps the middle still and changes only what stands around it.
 * `shown` lets the things out, `playing` keeps the drops running.
 */
export default function Diagram({ steps, step = 0, shown = true, playing = true, className = "" }) {
  const root = useRef(null);
  const hub = useRef(null);
  const { who, decides } = steps[step];

  useLayoutEffect(() => {
    hub.current = mountHub(root.current);
    return () => hub.current.destroy();
  }, []);
  useLayoutEffect(() => hub.current.show(shown ? step : null, { who, person: Boolean(decides) }), [shown, step, who, decides]);
  useEffect(() => hub.current.play(shown && playing), [shown, playing]);

  return (
    <div ref={root} className={`pipe ${className}`} aria-hidden="true">
      <svg fill="none" className="absolute inset-0 h-full w-full overflow-visible">
        {[0, 1].map((n) => <circle key={n} data-ring stroke="var(--line)" strokeDasharray={n ? "2 7" : undefined} />)}
        {[0, 1, 2].map((n) => <circle key={n} data-ripple stroke="var(--orange)" strokeWidth="1.5" />)}
        <path data-draw="routes" stroke="var(--line-strong)" />
        <path data-draw="trail" stroke="var(--orange)" strokeWidth="6" strokeLinecap="round" strokeDasharray="0.1 44" />
        <path data-draw="voice" stroke="var(--orange)" strokeWidth="2.5" strokeLinecap="round" />
        <path data-draw="skin" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="2" paintOrder="stroke" />
        <path data-draw="person" fill="var(--black)" />
        <path data-draw="dots" fill="var(--orange)" />
      </svg>
      <div className="pipe-centre" data-decides={Boolean(decides)}>
        <span className="pipe-mark"><img src={mark} alt="" width={64} height={64} loading="lazy" /></span>
        <span className="pipe-person"><User size={40} strokeWidth={1.5} /></span>
      </div>
      {steps.map((s, n) =>
        s.things.map(([x, y, way, what]) => (
          <div key={`${n}-${x}-${y}`} className={`pipe-thing ${n === step && shown ? "ws-play" : ""}`} data-step={n} data-x={x} data-y={y} data-way={way} style={{ left: `${x}%`, top: `${y}%`, translate: `-${x}% -${y}%`, transformOrigin: `${x}% ${y}%` }}>
            {what}
          </div>
        )),
      )}
      <span className="pipe-note">Sample data</span>
    </div>
  );
}
