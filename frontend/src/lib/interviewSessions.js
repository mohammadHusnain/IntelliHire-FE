// One interview of one candidate (screening or technical), as the hiring team sees it: the server's words made readable.

export const OPEN_SESSIONS = ["invited", "in_progress", "interrupted"];
export const FINISHED_SESSIONS = ["completed", "incomplete", "evaluating", "evaluated", "evaluation_failed"];
export const SESSION_STATUSES = [...OPEN_SESSIONS, ...FINISHED_SESSIONS, "expired", "cancelled"];

/** "not_recommended" as "Not recommended". */
export const words = (value) => String(value || "").replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());

export const sessionTone = (status) =>
  status === "evaluated" ? "success" : ["evaluation_failed", "expired", "cancelled"].includes(status) ? "danger" : OPEN_SESSIONS.includes(status) ? "warning" : "neutral";

export const recommendationTone = (value) => (value === "advance" ? "success" : value === "hold" ? "warning" : "danger");
