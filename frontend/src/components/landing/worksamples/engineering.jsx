import { Bar, Draw, GREY, INK, Line, ORANGE, Say, Sheet } from "./kit";

/** A small form with its spacing marked, and one button nobody can name. */
export const Component = () => (
  <>
    <Sheet x="50" y="24" w="220" h="150" r="12" />
    <Say x="70" y="52" fontSize="14" bold>Invite a teammate</Say>
    <Sheet x="70" y="66" w="180" h="34" r="8" />
    <Say x="82" y="87" soft>Work email</Say>
    <Line d="M240 101v14M236 101h8M236 115h8" strokeWidth="1" />
    <Say x="224" y="112" fontSize="11">16</Say>
    <rect x="70" y="116" width="96" height="36" rx="18" fill={INK} />
    <Say x="118" y="138" textAnchor="middle" style={{ fill: "#fff" }}>Send</Say>
    <Sheet x="178" y="116" w="36" h="36" r="18" />
    <path d="M189 134h.01M196 134h.01M203 134h.01" stroke={INK} strokeWidth="4" strokeLinecap="round" />
    <rect className="ws-go" style={{ "--x": "-69px" }} x="173" y="111" width="46" height="46" rx="23" fill="none" stroke={ORANGE} strokeWidth="2.5" />
    <g className="ws-in" style={{ "--at": "380ms" }}>
      <path d="M196 158v14" stroke={ORANGE} strokeWidth="2" />
      <rect x="162" y="172" width="68" height="24" rx="6" fill={ORANGE} />
      <Say x="196" y="188" textAnchor="middle" bold>No label</Say>
    </g>
  </>
);

/** One slow request, taken apart. */
export const Request = () => (
  <>
    <Sheet x="30" y="26" w="260" h="168" />
    <Say x="48" y="53" fontSize="13" bold>GET /orders?page=2</Say>
    <Say x="272" y="53" textAnchor="end" soft>200</Say>
    <path d="M30 68h260" stroke={GREY} />
    {[["Auth", 5, 104, 12], ["Query", 101, 109, 240], ["Render", 13, 210, 31]].map(([name, w, x, ms], n) => (
      <g key={name}>
        <Say x="48" y={94 + n * 26} soft>{name}</Say>
        <Bar className="ws-grow" style={{ "--at": `${n * 200}ms` }} x={x} y={85 + n * 26} w={w} h={10} fill={ms > 100 ? ORANGE : INK} />
        <Say x="272" y={94 + n * 26} textAnchor="end">{ms} ms</Say>
      </g>
    ))}
    <path d="M48 162h224" stroke={GREY} />
    <Say x="48" y="181" soft>Total</Say>
    <Say x="272" y="181" textAnchor="end" bold>283 ms</Say>
  </>
);

/** A release held back by one failed stage. */
export const Pipeline = () => (
  <>
    <Line d="M72 78h32M144 78h32" />
    <Line d="M216 78h32" stroke={GREY} />
    {["Build", "Test", "Scan", "Deploy"].map((name, n) => (
      <g key={name}>
        <circle cx={52 + n * 72} cy="78" r="20" fill={n < 2 ? INK : n === 2 ? ORANGE : "var(--surface)"} stroke={n === 3 ? GREY : "none"} />
        {n < 2 && <Line d={`M${44 + n * 72} 78l6 6 10-11`} stroke="#fff" />}
        {n === 2 && <Line d="M190 72l12 12M202 72l-12 12" />}
        <Say x={52 + n * 72} y="119" textAnchor="middle" soft={n === 3}>{name}</Say>
      </g>
    ))}
    <circle className="ws-spin" cx="196" cy="78" r="26" fill="none" stroke={ORANGE} strokeWidth="2.5" pathLength="1" strokeDasharray="0.7 0.3" strokeLinecap="round" />
    <Sheet x="32" y="144" w="256" h="42" r="8" />
    <Say x="48" y="169">Scan failed: 2 packages out of date</Say>
  </>
);

/** Response time over a day, and the hour it broke its limit. */
export const Latency = () => (
  <>
    <Sheet x="30" y="26" w="260" h="168" />
    <Say x="48" y="53" fontSize="13" bold>Slowest 5% of requests</Say>
    <path d="M48 104h224" stroke={INK} strokeDasharray="4 4" />
    <Say x="48" y="97" soft>Limit 400 ms</Say>
    <Draw d="M48 160C70 152 82 168 102 158S132 146 146 134 162 112 170 104" />
    <Draw at={400} stroke={ORANGE} strokeWidth="3" d="M170 104C178 82 186 70 198 71S214 88 220 104" />
    <Draw at={700} d="M220 104C228 128 238 150 252 154S264 150 272 156" />
    <circle className="ws-in" style={{ "--at": "700ms" }} cx="197" cy="71" r="5" fill={ORANGE} stroke="var(--surface)" strokeWidth="2" />
  </>
);

/** A level's tiles, and the jump that has to be possible. */
export const Level = () => (
  <>
    <Sheet x="30" y="26" w="260" h="168" />
    {[0, 1, 2, 3, 7, 8, 9].map((n) => <rect key={n} x={40 + n * 24.2} y="164" width="22" height="22" rx="3" fill={GREY} />)}
    {[7, 8].map((n) => <rect key={n} x={40 + n * 24.2} y="104" width="22" height="22" rx="3" fill={INK} />)}
    <rect x="54" y="142" width="20" height="20" rx="4" fill="none" stroke={INK} strokeDasharray="3 3" />
    <path d="M64 152Q147 0 230 92" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeDasharray="0.1 7" />
    <g className="ws-hop-x"><g className="ws-hop-y"><rect x="220" y="82" width="20" height="20" rx="4" fill={ORANGE} /></g></g>
  </>
);
