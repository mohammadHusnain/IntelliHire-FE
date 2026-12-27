// Evaluation (one total per candidate from the CV, the screening and the technical interview): the words and rules its screens share.

export const WEIGHTS = [
  { key: "weight_cv", label: "CV match" },
  { key: "weight_screening", label: "Screening" },
  { key: "weight_technical", label: "Technical" },
];
/** A stage by the server's own short name. */
export const stageLabel = (key) => ({ cv: "CV", screening: "Screening", technical: "Technical" })[key] ?? key;
/** What happens to the total when a stage has no score yet (the server's `missing_stage_policy`). */
export const POLICIES = [
  { value: "renormalise", label: "Ignore missing stages and rescale", said: "A missing stage is left out and the rest rescaled." },
  { value: "zero", label: "Treat missing stages as zero", said: "A missing stage counts as zero." },
];
export const weightsSum = (weights) => WEIGHTS.reduce((sum, w) => sum + Number(weights?.[w.key] || 0), 0);

export const STAGE_OPTIONS = [
  { value: "", label: "All stages" },
  { value: "cv", label: "CV scored" },
  { value: "screening", label: "Screening scored" },
  { value: "technical", label: "Technical scored" },
  { value: "complete", label: "All stages scored" },
];
export const PARTIAL_OPTIONS = [{ value: "", label: "Complete and partial" }, { value: "true", label: "Partial only" }, { value: "false", label: "Complete only" }];
export const COMPARE_MAX = 4;

export const reportTone = (status) => (status === "ready" ? "success" : status === "failed" ? "danger" : status === "generating" ? "warning" : "neutral");

/** Who may do what: the same roles the server lets through. */
export const canDecide = (role) => ["admin", "hr_manager", "recruiter"].includes(role);
export const canEditWeights = (role) => ["admin", "hr_manager"].includes(role);
