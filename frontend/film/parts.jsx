import { out, pull, run } from "./time";

const place = ([left, top]) => ({ left, top });

/** Words rise out of a mask one after another, like the headings on the page, and leave the same way. */
export function Title({ t, at, end, lines, xy, size, className = "" }) {
  const before = lines.map((_, i) => lines.slice(0, i).join(" ").split(" ").filter(Boolean).length);
  return (
    <p className={`f-title ${className}`} style={{ ...place(xy), fontSize: size }}>
      {lines.map((line, l) => (
        <span key={line} className="f-line">
          {line.split(" ").map((word, w) => {
            const [up, off] = [run(t, at + (before[l] + w) * 0.075, 0.8), run(t, end + (before[l] + w) * 0.03, 0.34, pull)];
            return <span key={word} className="f-word" style={{ visibility: off === 1 ? "hidden" : undefined, transform: `translateY(${(1 - up - off) * 120}%) rotate(${(1 - up) * 5}deg)` }}>{word}</span>;
          })}
        </span>
      ))}
    </p>
  );
}

export const Chip = ({ children, className = "", style }) => <span className={`f-chip ${className}`} style={style}>{children}</span>;

export const Note = ({ opacity, dark }) => <p className="f-note" data-dark={dark} style={{ opacity }}>Sample data</p>;

/** A score that rings itself in. The dot of the film is the pen. */
export function Ring({ at: [x, y, r], value, p, style, children }) {
  const length = 2 * Math.PI * r;
  return (
    <div className="f-ring" style={{ left: x - r, top: y - r, width: 2 * r, height: 2 * r, ...style }}>
      <svg viewBox={`0 0 ${2 * r} ${2 * r}`} fill="none" strokeWidth={18}>
        <circle cx={r} cy={r} r={r} stroke="var(--line-strong)" opacity={0.6} />
        <circle cx={r} cy={r} r={r} stroke="var(--orange)" strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - (p * value) / 100)} opacity={p > 0.002 ? 1 : 0} />
      </svg>
      <b style={{ fontSize: r * 0.98 }}>{Math.round(p * value)}</b>
      {children}
    </div>
  );
}

export const Meter = ({ value, p, className = "" }) => (
  <span className={`f-meter ${className}`}><i style={{ width: `${value}%`, transform: `scaleX(${out(p)})` }} /></span>
);
