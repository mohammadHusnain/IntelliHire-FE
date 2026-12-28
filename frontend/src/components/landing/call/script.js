/**
 * A sample screening call, second by second. The topics, their order and the length are the ones the AI interviewer works with
 * (backend: Module 7, `live/prompts.py` and `live_seconds`). Aisha is the sample candidate of the whole landing page.
 */
export const LENGTH = 180;

// `asks`: how many seconds the interviewer talks before the candidate does.
const PARTS = [
  { topic: "Introduction", asks: 9, seconds: 28, fact: "Frontend Developer" },
  { topic: "Current work", asks: 5, seconds: 25, fact: "At a startup" },
  { topic: "Experience", asks: 6, seconds: 33, fact: "3 years with React" },
  { topic: "Education", asks: 4, seconds: 21, fact: "BSc, 2022" },
  { topic: "Salary", asks: 5, seconds: 23, fact: "$2,400 a month" },
  { topic: "Work setup", asks: 5, seconds: 24, fact: "Hybrid works" },
  { topic: "Start date", asks: 4, seconds: 26, fact: "In 30 days" },
];

const startOf = (n) => PARTS.slice(0, n).reduce((sum, part) => sum + part.seconds, 0);
/** Each topic with the second it starts, and the one its answer is known. */
export const TOPICS = PARTS.map((part, n) => ({ ...part, from: startOf(n), known: startOf(n) + part.asks + Math.round((part.seconds - part.asks) * 0.6) }));
export const topicAt = (second) => TOPICS.findLast(({ from }) => second >= from);

const noise = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

/** How loud second `n` is, 0 to 1, and whose voice it is. A second of quiet lies between the two, and people breathe. */
function voiceAt(n) {
  const { from, asks, seconds } = topicAt(n);
  const [s, answer] = [n - from, seconds - asks - 1];
  const asking = s < asks;
  const [at, long] = asking ? [s, asks] : [s - asks - 1, answer - 1];
  if (at < 0 || at >= long) return { asking, loud: 0 };
  const swell = Math.sin(((at + 0.6) / (long + 0.2)) * Math.PI) ** 0.35;
  const breath = !asking && at % 7 === 6 ? 0.22 : 1;
  return { asking, loud: (0.3 + 0.7 * noise(n + 1)) * swell * breath };
}

const SECONDS = Array.from({ length: LENGTH }, (_, n) => voiceAt(n));

/** The bars of one voice as an SVG path, `LENGTH` wide: the interviewer grows up from 0, the candidate down. `every`: seconds to a bar. */
export function voicePath(asking, every = 1) {
  const bars = [];
  for (let n = 0; n < LENGTH; n += every) {
    const loud = Math.max(...SECONDS.slice(n, n + every).map((s) => (s.asking === asking ? s.loud : 0)));
    if (loud > 0) bars.push(`M${n + every / 2} ${asking ? -4 : 4}v${(asking ? -loud * 38 : loud * 52).toFixed(1)}`);
  }
  return bars.join("");
}

export const clock = (second) => `${Math.floor(second / 60)}:${String(second % 60).padStart(2, "0")}`;
