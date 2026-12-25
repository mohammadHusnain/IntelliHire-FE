import { Check } from "lucide-react";
import { roundBar } from "../layout";
import { Chip, Title } from "../parts";
import { inOut, mix, rise, run, soft, voice } from "../time";

const TURNS = [
  { who: "Interviewer", from: 15.55, to: 17.05, words: "A page is slow. How do you find out why?" },
  { who: "Candidate", from: 17.6, to: 19.1, words: "First I would check who is affected." },
];
const BARS = Array.from({ length: 56 }, (_, n) => 0.3 + Math.abs(Math.sin(n * 1.7) * 0.42) + Math.abs(Math.cos(n * 0.6) * 0.28));

/** The voice leaves the dot: it runs right from the interviewer, and left from the candidate. */
function Wave({ t, L: { talk } }) {
  const [a, b] = talk.bars;
  const back = run(t, 17.1, 0.6, inOut);
  const shift = back * (talk.voice[2] + 54);
  return BARS.map((h, n) => {
    const from = back < 0.5 ? n : BARS.length - 1 - n;
    const loud = TURNS.reduce((sum, turn) => sum + voice(t - from * 0.008, turn.from, turn.to), 0);
    const wave = 0.5 + 0.5 * Math.sin(t * 13 - from * 0.55);
    return <i key={n} className="f-wave" style={{ left: mix(a, b, n / (BARS.length - 1)) - shift, top: talk.voice[1], transform: `translate(-50%, -50%) scaleY(${0.05 + loud * h * (0.45 + 0.55 * wave)})`, opacity: run(t, 15.2 + n * 0.006, 0.4) }} />;
  });
}

/** 5. The dark room: the first rounds are held by the AI. It opens from the dot, and closes into a bar of the report. */
export default function Talk({ t, L }) {
  const { talk, rank, W, H } = L;
  const [open, shut, end] = [run(t, 14.6, 0.75, soft), run(t, 19.55, 0.7, inOut), 19.15];
  const bar = roundBar(L, 2);
  const clip = shut
    ? `inset(${bar.y * shut}px ${(W - bar.x - (bar.w * bar.score) / 100) * shut}px ${(H - bar.y - bar.h) * shut}px ${bar.x * shut}px round ${40 * shut}px)`
    : `circle(${open * Math.hypot(W, H)}px at ${mix(rank.list[0], talk.voice[0], open)}px ${mix(rank.list[1] + rank.head + rank.row / 2, talk.voice[1], open)}px)`;
  return (
    <div className="f-room" style={{ clipPath: clip }}>
      <Title t={t} at={14.85} end={end} lines={talk.lines} xy={talk.title} size={talk.size} />
      <p className="f-chips f-at" style={{ left: talk.rounds[0], top: talk.rounds[1] }}>
        <Chip style={rise(t, 15.15, end)}><Check size={34} strokeWidth={2.25} />Screening</Chip>
        <Chip className="f-chip-on" style={rise(t, 15.25, end)}>Technical</Chip>
      </p>
      <div style={{ opacity: 1 - run(t, end, 0.25) }}><Wave t={t} L={L} /></div>
      {TURNS.map(({ who, from, words }, n) => {
        const over = n ? end : 17.2;
        return (
          <div key={who} className="f-at" style={{ left: talk.say[0], top: talk.who[1], width: talk.width }}>
            <p className="f-soft" style={rise(t, from - 0.15, over)}>{who}</p>
            <p className="f-say" style={{ fontSize: talk.sayText, opacity: 1 - run(t, over, 0.25) }}>
              {words.split(" ").map((word, w) => <span key={w} style={rise(t, from + w * 0.15, Infinity, 18)}>{word}</span>)}
            </p>
          </div>
        );
      })}
    </div>
  );
}
