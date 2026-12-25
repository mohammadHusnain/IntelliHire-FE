import useCounter from "@/hooks/useCounter";
import useInView from "@/hooks/useInView";
import { at } from "./at";

export function WindowBar({ title, children }) {
  return (
    <div className="flex h-12 items-center justify-between gap-4 border-b border-[var(--line)] px-5 text-[14px]">
      <span className="truncate font-medium text-ink">{title}</span>
      <span className="shrink-0 tabular-nums text-[var(--grey-500)]">{children}</span>
    </div>
  );
}

export const Meter = ({ value, delay = 0, className = "" }) => (
  <span className={`block h-1.5 overflow-hidden rounded-full bg-[var(--line)] ${className}`}>
    <span className="ws-grow block h-full origin-left rounded-full bg-ink" style={{ width: `${value}%`, ...at(delay) }} />
  </span>
);

const HEIGHTS = Array.from({ length: 36 }, (_, n) => 24 + Math.abs(Math.sin(n * 1.7) * 46) + Math.abs(Math.cos(n * 0.6) * 30));

/** Somebody's voice. It moves for a few seconds, then rests. */
export const Wave = ({ className = "" }) => (
  <span className={`flex h-12 items-center gap-[3px] ${className}`}>
    {HEIGHTS.map((h, n) => (
      <span key={n} className="ws-wave w-[3px] rounded-full bg-current" style={{ height: `${h}%`, ...at((n % 7) * -140) }} />
    ))}
  </span>
);

/** A sentence that arrives word by word, the way a live transcript does. */
export const Spoken = ({ children, delay = 0, pace = 70 }) =>
  children.split(" ").map((word, n) => (
    <span key={n} className="ws-in inline-block whitespace-pre" style={at(delay + n * pace)}>{`${word} `}</span>
  ));

const RING = 2 * Math.PI * 52;

/** A score out of 100 that turns and counts up once it is seen. */
export function Dial({ value, label, size = 148 }) {
  const [ref, inView] = useInView({ threshold: 0.6 });
  const count = useCounter(value, 1100, inView);
  return (
    <span ref={ref} className="relative block shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" fill="none" strokeWidth="7">
        <circle cx="60" cy="60" r="52" stroke="var(--line)" />
        <circle className="ws-dial" cx="60" cy="60" r="52" stroke="var(--orange)" strokeLinecap="round" strokeDasharray={RING} strokeDashoffset={RING * (1 - value / 100)} style={{ "--full": RING }} />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center text-ink">
        <span className="font-medium leading-none tracking-[-0.03em] tabular-nums" style={{ fontSize: size * 0.3 }}>{count}</span>
        {label && <span className="mt-1 text-[14px]">{label}</span>}
      </span>
    </span>
  );
}
