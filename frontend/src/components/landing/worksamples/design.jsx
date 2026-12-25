import { Bar, Draw, GREY, INK, Line, ORANGE, Say, Sheet } from "./kit";

/** Three screens and the way between them. */
export const Flow = () => (
  <>
    {["Search", "Role", "Applied"].map((name, n) => (
      <g key={name}>
        <Sheet x={36 + n * 90} y="30" w="68" h="130" r="10" />
        <Say x={70 + n * 90} y="184" textAnchor="middle" soft>{name}</Say>
      </g>
    ))}
    {[0, 1, 2, 3].map((n) => <Bar key={n} x="46" y={44 + n * 26} w="48" h="18" fill={n === 1 ? ORANGE : "var(--line)"} rx="4" />)}
    <rect x="136" y="42" width="48" height="40" rx="4" fill="var(--line)" />
    <Bar x="136" y="92" w="42" /><Bar x="136" y="104" w="30" />
    <Bar x="136" y="132" w="48" h="16" fill={INK} />
    <circle cx="250" cy="82" r="15" fill={INK} />
    <Draw at={600} stroke="#fff" d="M243 82l5 5 9-10" />
    <Bar x="230" y="110" w="40" /><Bar x="238" y="122" w="24" />
    <Draw d="M97 79C112 79 108 95 122 95m-6-6 7 6-7 6" />
    <Draw at={300} d="M187 140C204 140 198 95 212 95m-6-6 7 6-7 6" />
  </>
);

/** One button in every state it can be in. */
export const States = () => (
  <>
    {["Default", "Hover", "Focus", "Disabled"].map((name, n) => {
      const x = 44 + (n % 2) * 128;
      const y = 48 + Math.floor(n / 2) * 78;
      return (
        <g key={name}>
          <Say x={x} y={y} soft>{name}</Say>
          <rect x={x} y={y + 10} width="104" height="38" rx="19" fill={n === 3 ? "var(--line)" : n === 1 ? "var(--grey-700)" : INK} />
          <Say x={x + 52} y={y + 33} textAnchor="middle" fontSize="13" style={{ fill: n === 3 ? "var(--grey-500)" : "#fff" }}>Apply</Say>
        </g>
      );
    })}
    <rect className="ws-in" style={{ "--at": "500ms" }} x="39" y="131" width="114" height="48" rx="24" fill="none" stroke={ORANGE} strokeWidth="2.5" />
    <path className="ws-go" style={{ "--x": "-128px" }} d="M252 84l1 19 5-5 8 0z" fill="var(--surface)" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
  </>
);

/** A page after its editor has been through it. */
export const Edited = () => (
  <>
    <Sheet x="42" y="22" w="236" h="176" />
    <Say x="60" y="50" fontSize="15" bold>Getting started</Say>
    <Say x="60" y="92" textLength="98" lengthAdjust="spacingAndGlyphs">In order to begin,</Say>
    <Say x="163" y="92">install the app.</Say>
    <Draw stroke={ORANGE} strokeWidth="2.5" d="M58 88h102" />
    <g className="ws-in" style={{ "--at": "450ms" }}>
      <rect x="60" y="60" width="40" height="19" rx="5" fill="var(--orange-light)" />
      <Say x="80" y="74" textAnchor="middle" bold>First,</Say>
    </g>
    <Bar x="60" y="110" w="190" /><Bar x="60" y="124" w="168" />
    <Bar x="60" y="150" w="182" /><Bar x="60" y="164" w="120" />
    <Draw at={300} stroke={ORANGE} strokeWidth="2.5" d="M230 118c14 4 22 16 14 24s-20 2-14-6" />
  </>
);

/** What is worth doing, and what it costs. */
export const Priorities = () => (
  <>
    <Sheet x="58" y="24" w="228" h="156" />
    <path d="M172 24v156M58 102h228" stroke={GREY} />
    <Say x="70" y="45" bold>Do first</Say>
    <Say x="274" y="169" textAnchor="end" soft>Not now</Say>
    <Say x="286" y="199" textAnchor="end" soft>Effort</Say>
    <Say transform="translate(46 24) rotate(-90)" textAnchor="end" soft>Impact</Say>
    {[[94, 132], [140, 156], [202, 58], [250, 76], [214, 128], [246, 140]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="6" fill={INK} />)}
    <path d="M206 122C190 92 160 78 134 74" fill="none" stroke={ORANGE} strokeWidth="2" strokeLinecap="round" strokeDasharray="0.1 6" />
    <circle className="ws-go" style={{ "--x": "94px", "--y": "58px" }} cx="120" cy="70" r="9" fill={ORANGE} />
  </>
);

const WEEK = [["A", [0, 2], [3, 1]], ["S", [0, 1], [1, 1], [2, 1]], ["M", [1, 3]]];

/** A team's week, with one day too full. */
export const Week = () => (
  <>
    <Sheet x="24" y="26" w="272" h="168" />
    {["Mon", "Tue", "Wed", "Thu", "Fri"].map((day, n) => <Say key={day} x={90 + n * 44} y="50" textAnchor="middle" soft>{day}</Say>)}
    {WEEK.map(([who, ...blocks], row) => (
      <g key={who}>
        <path d={`M24 ${62 + row * 44}h272`} stroke={GREY} />
        <circle cx="48" cy={84 + row * 44} r="11" fill="var(--line)" />
        <Say x="48" y={88 + row * 44} textAnchor="middle">{who}</Say>
        {blocks.map(([from, days]) => <rect key={from} x={70 + from * 44} y={73 + row * 44} width={days * 44 - 4} height="22" rx="5" fill={INK} />)}
      </g>
    ))}
    <Line d="M184 134c16 14 44 14 58 2" stroke={ORANGE} strokeDasharray="0.1 6" />
    <rect className="ws-go" style={{ "--x": "-88px", "--y": "7px" }} x="246" y="117" width="40" height="22" rx="5" fill={ORANGE} />
  </>
);
