import { summarise } from "@/lib/interview/evaluate";

const answer = (communication, structure, confidence, technical, star, quantified) => ({
  skipped: false,
  score: Math.round((communication + structure + confidence + technical) / 4),
  dimensions: { communication, structure, confidence, technical },
  metrics: { words: 120, wpm: 142, fillers: 0, hedges: 0, skillsMentioned: ["React", "TypeScript"], quantified, star: { s: star, a: star, r: star } },
});

/** The sample report shown on the page. The answers are made up; the scoring is the product's own. */
export const SAMPLE_REPORT = summarise([
  answer(84, 78, 80, 72, true, true),
  answer(80, 76, 82, 70, true, false),
  answer(86, 70, 78, 74, true, true),
  answer(78, 72, 76, 68, false, false),
  answer(82, 80, 82, 72, true, true),
  answer(80, 66, 76, 70, false, false),
]);
