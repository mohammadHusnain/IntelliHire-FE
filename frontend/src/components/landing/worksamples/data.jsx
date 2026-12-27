import { Draw, GREY, INK, ORANGE, Say, Sheet } from "./kit";

const DOTS = Array.from({ length: 26 }, (_, n) => {
  const x = 64 + n * 8.2;
  return [x, 164 - (x - 58) * 0.52 + Math.sin(n * 2.4) * 17 + Math.cos(n * 5.1) * 8];
});

/** Points, and the line that explains them. */
export const Scatter = () => (
  <>
    <path d="M46 28v154h240" fill="none" stroke={INK} />
    {DOTS.map(([x, y]) => <circle key={x} cx={x} cy={y.toFixed(1)} r="4" fill="var(--surface)" stroke={INK} strokeWidth="1.5" />)}
    <Draw stroke={ORANGE} strokeWidth="3" d="M56 165L282 48" />
    <Say x="286" y="201" textAnchor="end" soft>Floor area</Say>
    <Say x="56" y="38" soft>Price</Say>
  </>
);

/** What a spam filter got right, and what it let through. */
export const Matrix = () => (
  <>
    {["Spam", "Not spam"].map((name, n) => (
      <g key={name}>
        <Say x={150 + n * 92} y="42" textAnchor="middle" soft>{name}</Say>
        <Say x="94" y={86 + n * 68} textAnchor="end" soft>{name}</Say>
      </g>
    ))}
    {[[86, 0, 0], [14, 1, 0], [9, 0, 1], [91, 1, 1]].map(([count, col, row], n) => {
      const right = col === row;
      return (
        <g key={count} className="ws-in" style={{ "--at": `${n * 110}ms` }}>
          <Sheet x={106 + col * 92} y={52 + row * 68} w="88" h="64" r="8" {...(right ? { fill: INK } : count === 14 && { fill: ORANGE, stroke: ORANGE })} />
          <Say x={150 + col * 92} y={90 + row * 68} textAnchor="middle" fontSize="18" bold style={right ? { fill: "#fff" } : undefined}>{count}</Say>
        </g>
      );
    })}
    <path d="M106 200h180" stroke={GREY} />
  </>
);
