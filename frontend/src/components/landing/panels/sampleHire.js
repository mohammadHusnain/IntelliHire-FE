/** The one sample hire told all over the landing page and in the film. In order of match; `applied` is the row each one stood in before the ranking. */
export const APPLICANTS = [
  { name: "Aisha Khan", match: 90, applied: 2, status: "shortlisted" },
  { name: "Daniel Okafor", match: 84, applied: 0, status: "shortlisted" },
  { name: "Mei Lin", match: 78, applied: 4, status: "shortlisted" },
  { name: "Tomás Rivera", match: 63, applied: 1, status: "under_review" },
  { name: "Sara Ahmed", match: 47, applied: 3, status: "under_review" },
];

/** The product's own default weights, and what they add up to. */
export const ROUNDS = [
  { name: "CV match", weight: 30, score: 90 },
  { name: "Screening", weight: 30, score: 80 },
  { name: "Technical", weight: 40, score: 85 },
];
export const OVERALL = Math.round(ROUNDS.reduce((sum, r) => sum + r.score * r.weight, 0) / 100);
