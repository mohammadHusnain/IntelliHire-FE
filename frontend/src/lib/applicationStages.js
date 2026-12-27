const STAGES = [
  { key: "cv", label: "CV review" },
  { key: "screening", label: "Screening interview" },
  { key: "technical", label: "Technical interview" },
  { key: "decision", label: "Decision" },
];

/** The four stages for a list row. The list says only which stage is current (none once decided); the application page gets the full story from the server. */
export function stagesFor(currentStage) {
  const at = STAGES.findIndex((s) => s.key === currentStage);
  return STAGES.map((s, i) => ({ ...s, state: at < 0 || i < at ? "done" : i === at ? "current" : "waiting" }));
}

export const stageLabel = (currentStage) => STAGES.find((s) => s.key === currentStage)?.label || "Decided";

export const applicationTone = ({ status, pendingInvitation }) =>
  status === "selected" ? "success" : status === "rejected" ? "neutral" : pendingInvitation ? "brand" : "warning";
