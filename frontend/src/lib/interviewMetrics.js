// The interview KPIs the server scores (Module 7 rubrics.metrics_for), by their API keys.
export const METRIC_LABELS = {
  linguistic_ability: "Language & fluency",
  confidence: "Confidence",
  communication: "Communication",
  capability: "Problem solving",
  skills: "Skills & knowledge",
  relevance: "Relevance",
  motivation: "Motivation",
  technical_depth: "Technical depth",
  // The technical round's own four, scored on the interview as a whole.
  conceptual_understanding: "Conceptual understanding",
  technical_understanding: "Technical understanding",
  problem_understanding: "Problem understanding",
};

export const metricLabel = (key) => METRIC_LABELS[key] || key.replaceAll("_", " ");
