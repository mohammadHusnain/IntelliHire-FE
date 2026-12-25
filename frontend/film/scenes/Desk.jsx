import { APPLICANTS } from "@/components/landing/panels/sampleHire";
import { lineAt, scoreRing, sorted } from "../dot";
import { DEPTH, LEAN, ROW, onDesk } from "../layout";
import { Chip, Note, Ring, Title } from "../parts";
import { inOut, mix, out, pull, rise, run, soft } from "../time";

const COLUMN = 236;
const [BEST] = APPLICANTS;
const BARS = [[74, 52, 88, 66], [58, 82, 46, 78], [84, 62, 74, 50], [66, 90, 58, 72]];

const SHEETS = Array.from({ length: 52 }, (_, i) => {
  const [row, col] = [Math.floor(i / 13), (i % 13) - 6];
  return { row, col, spin: ((i * 47) % 29) - 14, score: 34 + ((i * 37) % 51), bars: BARS[(i * 7) % 4] };
});

function Sheet({ t, L, row, col, spin, score, bars }) {
  const [pickedRow, pickedCol] = L.desk.pick;
  const down = run(t, 3.75 + Math.abs(col) * 0.045 + row * 0.09, 0.95);
  const read = run(lineAt(t), row * ROW + 40, -150, soft);
  const gone = run(t, 7.75 + Math.hypot(row - pickedRow, col - pickedCol) * 0.035, 0.6, pull);
  if (down === 0 || gone === 1) return null;
  const [x, y, z] = onDesk(L, col * COLUMN, row * ROW, (1 - down) * 620);
  return (
    <div className="f-sheet" style={{ opacity: Math.min(1, down * 2.5) * (1 - gone), transform: `translate3d(${x}px, ${y + gone * 420}px, ${z + 90 * run(t, 3.8, 4, soft)}px) rotateX(${LEAN}deg) rotateZ(${(1 - down) * spin}deg)` }}>
      <i className="f-face" />
      {bars.map((w, n) => <i key={n} style={{ width: `${w}%`, background: read > 0.5 ? "#8E8D87" : undefined }} />)}
      <b style={{ opacity: read, transform: `translateY(${(1 - read) * 16}px)` }}>{score}%</b>
    </div>
  );
}

const BLOCKS = [["Skills", ["React", "TypeScript", "Testing"]], ["Experience", [92, 70, 84]], ["Education", [64, 48]], ["Projects", [78]]];

/** The one that is picked: it stands up from the desk, is explained, and becomes the first row of the list. */
function BestCv({ t, L }) {
  const [cx, cy, size] = L.score.cv;
  const [row, col] = L.desk.pick;
  const down = run(t, 3.75 + Math.abs(col) * 0.045 + row * 0.09, 0.95);
  const up = run(t, 7.7, 1.15, inOut);
  const file = run(t, 12.05, 0.6, inOut);
  if (down === 0 || file === 1) return null;
  const flat = onDesk(L, col * COLUMN, row * ROW, (1 - down) * 620);
  flat[2] += 90 * run(t, 3.8, 4, soft);
  const { list, head } = L.rank;
  const face = [cx - L.W / 2, cy - L.desk.horizon, 0];
  const slot = [list[0] + 150 - L.W / 2, list[1] + head + L.rank.row * (mix(BEST.applied, 0, sorted(t)) + 0.5) - L.desk.horizon, 0];
  const [x, y, z] = face.map((v, n) => mix(mix(flat[n], v, up), slot[n], file));
  const scale = mix(mix(190 / 600, size, up), 0.1, file);
  const sway = -9 + 5 * run(t, 8.6, 3.6, soft);
  const read = run(lineAt(t), row * ROW + 40, -150, soft);
  const mark = (n) => run(t, 10.55 + n * 0.16, 0.45, inOut);
  return (
    <div className="f-cv" style={{ opacity: Math.min(1, down * 2.5) * (1 - run(t, 12.4, 0.25)), borderColor: read > 0.5 ? "var(--orange)" : undefined, transform: `translate3d(${x}px, ${y}px, ${z}px) rotateX(${LEAN * (1 - up)}deg) rotateY(${mix(0, sway, up) * (1 - file) - 26 * Math.sin(Math.PI * up)}deg) scale(${scale})` }}>
      <div className="f-cv-head">
        <i className="f-face" />
        <span><strong>{BEST.name}</strong>Frontend Developer</span>
      </div>
      {BLOCKS.map(([name, rows], n) => (
        <div key={name} className="f-cv-block">
          <span className="f-cv-name">{name}{n < 3 && <u style={{ transform: `scaleX(${mark(n)})` }} />}</span>
          {n === 0 ? <p>{rows.map((skill) => <Chip key={skill}>{skill}</Chip>)}</p> : rows.map((w) => <i key={w} style={{ width: `${w}%` }} />)}
        </div>
      ))}
      <b style={{ opacity: read * (1 - run(t, 7.7, 0.4)) }}>{BEST.match}%</b>
    </div>
  );
}

const WHY = [["50% fixed rules", "Skills, experience, education"], ["50% AI review", "The whole CV against the role"]];

/** 2 and 3. The CVs land on the desk and are read; one is picked up, and its score explained. */
export default function Desk({ t, L }) {
  const { ring, why, whyGap, whyWidth, title } = L.score;
  const end = 11.95;
  return (
    <>
      <div className="f-desk" style={{ perspective: DEPTH, perspectiveOrigin: `50% ${L.desk.horizon}px` }}>
        <div className="f-origin" style={{ top: L.desk.horizon }}>
          {SHEETS.filter(({ row, col }) => row !== L.desk.pick[0] || col !== L.desk.pick[1]).map((sheet) => <Sheet key={`${sheet.row} ${sheet.col}`} t={t} L={L} {...sheet} />)}
          <BestCv t={t} L={L} />
        </div>
      </div>
      <Title t={t} at={4.35} end={7.45} lines={L.W > L.H ? ["Every CV is read"] : ["Every CV", "is read"]} xy={L.desk.title} size={L.size} />
      <Title t={t} at={8.35} end={end} lines={["Every score", "shows why"]} xy={title} size={L.size} />
      <Ring at={ring} value={BEST.match} p={scoreRing(t)} style={rise(t, 8.7, end)} />
      {WHY.map(([name, what], n) => {
        const p = run(t, 9.9 + n * 0.3, 0.8);
        return (
          <div key={name} className="f-why f-at" style={{ left: why[0] + n * whyGap[0], top: why[1] + n * whyGap[1], width: whyWidth, ...rise(t, 9.8 + n * 0.3, end + 0.05) }}>
            <i data-n={n} style={{ transform: `scaleX(${out(p)})` }} />
            <strong>{name}</strong>{what}
          </div>
        );
      })}
      <Note opacity={run(t, 5, 0.5) * (1 - run(t, 14.5, 0.3))} />
    </>
  );
}
