import { ROUNDS } from "@/components/landing/panels/sampleHire";

/** Where things stand in each cut, in pixels. `wide` is for desktop and tablet, `tall` for phones. */
export const CUTS = {
  wide: {
    W: 1920, H: 1080, size: 156,
    role: { lines: ["Frontend Developer"], x: 150, y: 330, size: 178, chips: [150, 626, 1620], publish: [150, 790] },
    desk: { title: [150, 104], horizon: 300, near: 640, pick: [1, 2] },
    score: { title: [150, 120], cv: [1480, 560, 1], ring: [320, 700, 150], why: [570, 580], whyGap: [0, 176], whyWidth: 520 },
    rank: { title: [150, 384], size: 160, list: [880, 122, 890], head: 96, row: 148 },
    talk: { title: [150, 112], lines: ["AI runs the first rounds"], size: 128, rounds: [150, 290], voice: [216, 560, 120], bars: [330, 1770], who: [150, 706], say: [150, 760], width: 1620, sayText: 98 },
    report: { title: [150, 120], ring: [400, 640, 200], card: [940, 150, 830], row: 188 },
    decide: { title: [150, 160], lines: ["You decide"], size: 250, who: [150, 556], y: 680, h: 160, text: 66, pills: [[150, 390], [570, 350], [950, 430]] },
    practise: { title: [150, 300], size: 162, sub: [156, 684], tray: [850, 110, 1040] },
    logo: { x: 430, y: 330, w: 1060, line: 706, text: 62 },
  },
  tall: {
    W: 1080, H: 1350, size: 150,
    role: { lines: ["Frontend", "Developer"], x: 84, y: 300, size: 204, chips: [84, 780, 912], publish: [84, 1070] },
    desk: { title: [84, 90], horizon: 500, near: 640, pick: [1, 1] },
    score: { title: [84, 90], cv: [764, 748, 0.74], ring: [262, 740, 150], why: [84, 1094], whyGap: [476, 0], whyWidth: 436 },
    rank: { title: [84, 90], size: 150, list: [84, 470, 912], head: 96, row: 146 },
    talk: { title: [84, 90], lines: ["AI runs the", "first rounds"], size: 150, rounds: [84, 446], voice: [144, 716, 112], bars: [246, 996], who: [84, 886], say: [84, 946], width: 912, sayText: 92 },
    report: { title: [84, 90], ring: [540, 464, 162], card: [84, 770, 912], row: 140 },
    decide: { title: [84, 150], lines: ["You", "decide"], size: 270, who: [84, 760], y: 880, h: 136, text: 54, pills: [[84, 276], [380, 254], [654, 342]] },
    practise: { title: [84, 90], size: 160, sub: [88, 462], tray: [40, 556, 1000] },
    logo: { x: 100, y: 450, w: 880, line: 762, text: 56 },
  },
};

/** The orange dot in the logo picture, as parts of its width. */
export const logoDot = ({ logo: { x, y, w } }) => ({ x: x + w * 0.052, y: y + w * 0.0412, w: w * 0.0545, h: w * 0.0545 });

export const PUBLISH = { w: 300, h: 120 };

/** The desk of CVs: a plane that leans away. `v` runs up the plane; the result is a place on screen. */
export const LEAN = 58;
export const DEPTH = 1500;
export const ROW = 312;
const [COS, SIN] = [Math.cos((LEAN * Math.PI) / 180), Math.sin((LEAN * Math.PI) / 180)];
export const onDesk = ({ desk: { near } }, u, v, up = 0) => [u, near - v * COS - up * SIN, up * COS - v * SIN];
export const deskLine = (L, v) => {
  const [, y, z] = onDesk(L, 0, v);
  return L.desk.horizon + (y * DEPTH) / (DEPTH - z);
};

/** The bar of the last round in the report, which the dark room shrinks into. */
export function roundBar({ report: { card: [x, y, w], row } }, n) {
  return { x: x + 48, y: y + 132 + n * row + (row > 160 ? 104 : 84), w: w - 96, h: 14, score: ROUNDS[n].score };
}
