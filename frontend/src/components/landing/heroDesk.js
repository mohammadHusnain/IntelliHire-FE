// The hero's picture: a desk of CVs seen in perspective, and one that rises from it and leans through the headline.
// The still picture (SVG) and the 3D scene share this layout, so one can replace the other in place.
// Units are pixels on a 1440 x 860 stage. The origin is its middle, y points up and z towards the viewer.
export const STAGE_W = 1440;
export const STAGE_H = 860;
export const EYE = 1100; // distance from the viewer to the stage
export const SHEET_W = 120;
export const SHEET_H = 165;
export const PITCH_U = 146;
export const PITCH_V = 192;

// The desk leans towards the viewer by this angle, hinged at its front edge.
export const TILT = 0.61;
export const FRONT = -404;
export const LINES_END = 620; // the lines on the desk stop short of the headline
const SIN = Math.sin(TILT);
const COS = Math.cos(TILT);

const onScreen = (x, y, z) => {
  const s = EYE / (EYE - z);
  return [x * s, -y * s];
};

/** Where a point of the desk lands on the stage, in SVG coordinates. `u` runs right, `v` away, `h` up from the desk. */
export const project = (u, v, h = 0) => onScreen(u, FRONT + v * SIN + h * COS, h * SIN - v * COS);

// The words and the search stay on clear ground: free space to the left and right of the middle, row by row.
const CLEAR = [[0, 0], [520, 380], [540, 440]];

export const SHEETS = CLEAR.flatMap(([left, right], row) =>
  Array.from({ length: 13 }, (_, n) => ({ row, col: n - 6, u: (n - 6) * PITCH_U, v: row * PITCH_V })).filter(({ u, v }) => {
    const [x] = project(u, v + SHEET_H / 2);
    return Math.abs(x) >= (x < 0 ? left : right) && Math.abs(x) < STAGE_W / 2 + SHEET_W / 2;
  }),
).map((s, i) => ({ ...s, i, print: i % 4 }));

// The empty places in the front row a CV can rise from.
const slot = (col) => SHEETS.findIndex((s) => s.row === 0 && s.col === col);
const REST = slot(2);
const SLOTS = [slot(1), slot(3), slot(-2), slot(0), slot(-1)];

/** The sheet that rises. `picked` is any number (or null at rest); the same number always raises the same sheet. */
export const raisedSheet = (picked) => (picked === null ? REST : SLOTS[picked % SLOTS.length]);

/** Its size and pose once it leans through the headline. */
export const RAISED = { w: 214, h: 294, depth: 14, at: [232, 176, 50], turn: [-0.1, -0.52, -0.27] };

/** The raised sheet's own (x, y, z) on the stage, in SVG coordinates. Rotation order is three.js's own, XYZ. */
export function projectRaised(x, y, z = 0) {
  const [rx, ry, rz] = RAISED.turn;
  const [x1, y1] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
  const [x2, z2] = [x1 * Math.cos(ry) + z * Math.sin(ry), z * Math.cos(ry) - x1 * Math.sin(ry)];
  const [y3, z3] = [y1 * Math.cos(rx) - z2 * Math.sin(rx), y1 * Math.sin(rx) + z2 * Math.cos(rx)];
  const [ax, ay, az] = RAISED.at;
  return onScreen(x2 + ax, y3 + ay, z3 + az);
}

/** What is printed on a CV: a portrait and bars, as [x, y, w, h] from its top left corner. */
export const PRINT = {
  portrait: [27, 28, 12],
  bars: [0, 1, 2, 3].map((n) => [
    [48, 19, 50, 6],
    [48, 31, 34, 5],
    ...[0, 1, 2, 3, 4, 5].map((line) => [15, 58 + line * 15, 44 + ((n * 17 + line * 23) % 46), 5]),
  ]),
};

/** The same on the raised sheet, where the first two bars give way to a role's name. */
export const RAISED_PRINT = {
  portrait: [48, 52, 21],
  name: [84, 48, 21],
  bars: [[84, 36, 88, 11], [84, 57, 56, 8], [28, 104, 150, 8], [28, 128, 118, 8], [28, 152, 138, 8], [28, 194, 60, 11], [28, 220, 150, 8], [28, 244, 104, 8]],
};

/** A role's name on one or two lines, without what is in brackets. */
export function nameLines(role) {
  if (!role) return [];
  const words = role.replace(/\s*\(.*\)/, "").split(" ");
  const half = Math.ceil(words.length / 2);
  return [words.slice(0, half), words.slice(half)].filter((w) => w.length).map((w) => w.join(" "));
}
