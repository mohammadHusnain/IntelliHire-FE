import { LINES_END, PITCH_U, PRINT, RAISED, RAISED_PRINT, SHEETS, SHEET_H, SHEET_W, STAGE_H, STAGE_W, nameLines, project, projectRaised, raisedSheet } from "./heroDesk";

const path = (points) => `M${points.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join("L")}Z`;
const box = (sheet, [x, y, w, h], lift = 0) => {
  const at = (px, py) => project(sheet.u - SHEET_W / 2 + px, sheet.v + SHEET_H - py, lift);
  return path([at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)]);
};
const disc = (sheet, [x, y, r]) =>
  path(Array.from({ length: 14 }, (_, n) => project(sheet.u - SHEET_W / 2 + x + r * Math.cos((n / 7) * Math.PI), sheet.v + SHEET_H - y + r * Math.sin((n / 7) * Math.PI), 3)));

const whole = [0, 0, SHEET_W, SHEET_H];
const DRAWN = SHEETS.map((s) => ({
  i: s.i,
  shadow: box(s, [-3, 4, SHEET_W + 6, SHEET_H + 4]),
  body: box(s, whole, 3),
  print: [disc(s, PRINT.portrait), ...PRINT.bars[s.print].map((b) => box(s, b, 3))].join(""),
})).reverse(); // far rows first

const LINES = Array.from({ length: 14 }, (_, n) => {
  const u = (n - 6.5) * PITCH_U;
  const [a, b] = [project(u, -20), project(u, LINES_END)];
  return `M${a.map((v) => v.toFixed(1)).join(" ")}L${b.map((v) => v.toFixed(1)).join(" ")}`;
}).join("");

/** The raised sheet drawn flat, then laid into place. Its thickness is the same frame again, further back. */
function lay(z) {
  const { w, h } = RAISED;
  const [o, right, down] = [projectRaised(-w / 2, h / 2, z), projectRaised(w / 2, h / 2, z), projectRaised(-w / 2, -h / 2, z)];
  return `matrix(${(right[0] - o[0]) / w} ${(right[1] - o[1]) / w} ${(down[0] - o[0]) / h} ${(down[1] - o[1]) / h} ${o[0]} ${o[1]})`;
}
const FRONT = lay(RAISED.depth / 2);
const BACK = lay(-RAISED.depth / 2);

/** The hero's still picture. `role` is printed on the raised CV. */
export default function HeroSheets({ picked = null, role = null, className = "" }) {
  const gone = raisedSheet(picked);
  const [cx, cy, r] = RAISED_PRINT.portrait;
  const [nameX, nameY, step] = RAISED_PRINT.name;
  const frame = { x: 3.5, y: 3.5, width: RAISED.w - 7, height: RAISED.h - 7, rx: 14, strokeWidth: 7 };

  return (
    <svg viewBox={`${-STAGE_W / 2} ${-STAGE_H / 2} ${STAGE_W} ${STAGE_H}`} className={className} aria-hidden="true" focusable="false">
      <linearGradient id="desk-lines" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={STAGE_H / 2} y2="0">
        <stop stopColor="var(--line)" />
        <stop offset="1" stopColor="var(--paper)" />
      </linearGradient>
      <path d={LINES} stroke="url(#desk-lines)" fill="none" />
      {DRAWN.map(({ i, shadow, body, print }) =>
        i === gone ? (
          <path key={i} d={body} fill="var(--orange-light)" />
        ) : (
          <g key={i}>
            <path d={shadow} fill="var(--text-primary)" opacity="0.06" />
            <path d={body} fill="var(--surface)" stroke="var(--line-strong)" />
            <path d={print} fill="var(--line-strong)" />
          </g>
        ),
      )}
      <g className="lp-raised">
        <g key={role} className="lp-raised-in">
          <rect transform={BACK} {...frame} fill="none" stroke="var(--orange-hover)" />
          <g transform={FRONT}>
            <rect {...frame} fill="var(--orange)" fillOpacity="0.1" stroke="var(--orange)" />
            <circle cx={cx} cy={cy} r={r} fill="var(--orange)" />
            {RAISED_PRINT.bars.slice(role ? 2 : 0).map(([x, y, w, h]) => (
              <rect key={y} x={x} y={y} width={w} height={h} rx={h / 2} fill="var(--orange)" />
            ))}
            {nameLines(role).map((line, n) => (
              <text key={line} x={nameX} y={nameY + n * step} fontSize="18" fontWeight="600" fill="var(--orange)">
                {line}
              </text>
            ))}
          </g>
        </g>
      </g>
    </svg>
  );
}
