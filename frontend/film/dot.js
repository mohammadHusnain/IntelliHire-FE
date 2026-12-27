import { APPLICANTS, OVERALL } from "@/components/landing/panels/sampleHire";
import { DEPTH, PUBLISH, ROW, deskLine, logoDot, onDesk } from "./layout";
import { inOut, linear, mix, run, soft, voice } from "./time";

const round = (x, y, d) => ({ x, y, w: d, h: d });
const pen = ([x, y, r], value, p) => {
  const turn = 2 * Math.PI * ((value / 100) * p) - Math.PI / 2;
  return round(x + r * Math.cos(turn), y + r * Math.sin(turn), 46);
};

/** When the CVs are read: the line passes over the desk from the far row to the near one. */
export const lineAt = (t) => mix(3.55 * ROW, -0.62 * ROW, run(t, 5.05, 2.2, soft));
export const typed = (t, letters) => Math.round(run(t, 0.85, 1.3, linear) * letters);
export const scoreRing = (t) => run(t, 8.95, 1.4, inOut);
export const reportRing = (t) => run(t, 20.45, 1.25, inOut);
export const sorted = (t) => run(t, 13.05, 0.75, inOut);

/** The one orange dot of the film. Each stop says from when it goes somewhere, how long it takes, and where that is by then. */
function stops(L, caret) {
  const { role, rank, talk, decide, score, report } = L;
  const [pick, side] = [L.desk.pick, onDesk(L, L.desk.pick[1] * 236, L.desk.pick[0] * ROW)];
  const near = DEPTH / (DEPTH - side[2]);
  const chosen = round(L.W / 2 + side[0] * near, deskLine(L, pick[0] * ROW), 46);
  const [button, last] = [{ x: role.publish[0] + PUBLISH.w - 54, y: role.publish[1] + PUBLISH.h / 2 + 8 }, decide.pills[2]];
  const middle = decide.y + decide.h / 2;
  const first = APPLICANTS[0].applied;
  const speak = (x, from, to) => (t) => round(x, talk.voice[1], talk.voice[2] * (0.82 + 0.4 * voice(t, from, to)));
  return [
    { at: -1, len: 0.1, to: () => logoDot(L) },
    { at: 0.35, len: 0.5, to: (t) => ({ ...caret[typed(t, caret.length - 1)], w: 12, h: role.size * 0.86 }) },
    { at: 2.4, len: 0.55, arc: -90, to: (t) => round(button.x, button.y, 50 - 16 * Math.sin(Math.PI * run(t, 3, 0.3, linear))) },
    { at: 3.4, len: 0.75, to: () => round(L.W / 2, deskLine(L, 3.55 * ROW), 40) },
    { at: 4.5, len: 0.55, to: (t) => ({ x: L.W / 2, y: deskLine(L, lineAt(t)), w: L.W * 1.1, h: 7 }) },
    { at: 7.3, len: 0.5, to: () => chosen },
    { at: 7.95, len: 0.95, arc: -120, to: (t) => pen(score.ring, APPLICANTS[0].match, scoreRing(t)) },
    { at: 12.15, len: 0.6, arc: -80, to: (t) => round(rank.list[0], rank.list[1] + rank.head + rank.row * (mix(first, 0, sorted(t)) + 0.5), 40) },
    { at: 14.6, len: 0.65, to: speak(talk.voice[0], 15.55, 17.05) },
    { at: 17.1, len: 0.6, to: speak(talk.bars[1] - talk.voice[2] / 2, 17.65, 19.3) },
    { at: 19.55, len: 0.85, to: (t) => pen(report.ring, OVERALL, reportRing(t)) },
    { at: 22.3, len: 0.65, arc: -90, to: () => round(decide.pills[1][0] + decide.pills[1][1] / 2, middle + decide.h * 0.62, 52) },
    { at: 23.2, len: 0.45, to: (t) => round(last[0] + last[1] * 0.72, middle + 12, 52 - 18 * Math.sin(Math.PI * run(t, 23.65, 0.24, linear))) },
    { at: 23.8, len: 0.4, to: () => ({ x: last[0] + last[1] / 2, y: middle, w: last[1], h: decide.h }) },
    { at: 24.95, len: 0.7, to: () => round(L.W / 2, L.H / 2, Math.hypot(L.W, L.H) * 1.06) },
    { at: 27.55, len: 0.8, to: () => logoDot(L) },
  ];
}

const KEYS = ["x", "y", "w", "h"];
const at = (list, t) =>
  list.reduce((now, { at: from, len, arc = 0, to }) => {
    if (t < from) return now;
    const [p, goal] = [run(t, from, len, inOut), to(t)];
    const next = Object.fromEntries(KEYS.map((k) => [k, now ? mix(now[k], goal[k], p) : goal[k]]));
    next.y += arc * Math.sin(Math.PI * p);
    return next;
  }, null);

/** Place, size and shape of the dot. A round dot that flies is drawn out along its way. */
export function makeDot(L, caret) {
  const list = stops(L, caret);
  return (t) => {
    const [now, then] = [at(list, t), at(list, t - 1 / 60)];
    const [dx, dy] = [now.x - then.x, now.y - then.y];
    const isRound = Math.abs(now.w - now.h) < 1 && now.w < 140;
    const pullOut = isRound ? Math.min(0.55, Math.hypot(dx, dy) / 130) : 0;
    return { ...now, turn: pullOut ? Math.atan2(dy, dx) : 0, stretch: 1 + pullOut, squeeze: 1 - pullOut * 0.45 };
  };
}
