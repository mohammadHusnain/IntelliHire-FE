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
};

export const metricLabel = (key) => METRIC_LABELS[key] || key.replaceAll("_", " ");
