// AI-powered dynamic assessments, Module 14: a candidate builds a multiple-choice test for a role, sits it against a
// server-owned timer, and gets a scored report. The server holds the answer key: nothing in a sitting carries it, and
// the numbers in a report are computed in code (the AI only writes the explanations and the advice).
import { api } from "./client";

function query(params) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, v);
  const t = q.toString();
  return t ? `?${t}` : "";
}
const one = (id) => `/candidate/assessments/${encodeURIComponent(id)}/`;
const attempt = (id) => `/candidate/assessment-attempts/${encodeURIComponent(id)}/`;

export const assessmentsApi = {
  /** `status`: generating | failed | not_started | in_progress | completed. */
  list: ({ status = "", q = "", page = 1 } = {}, { signal } = {}) => api.get(`/candidate/assessments/${query({ status, q: q.trim(), page })}`, { signal }),
  /**
   * `{title, job_role, job_description, skills[], difficulty, question_count, duration_minutes, instructions}`.
   * The questions are written in the background: poll `get` until `generation_status` is `ready` or `failed`.
   * 409 `generation_in_progress` (carries `assessment_id`) · 429 the daily limit (the client reports every 429 with code `throttled`: check `status`).
   */
  create: (body) => api.post("/candidate/assessments/", body),
  get: (id, { signal } = {}) => api.get(one(id), { signal }),
  remove: (id) => api.delete(one(id)),
  /** Write the questions again after a failure. */
  regenerate: (id) => api.post(`${one(id)}regenerate/`, undefined),
  /** Starts the countdown (or resumes the open sitting). 201 new · 200 resumed · 409 `assessment_not_ready`. */
  start: (id) => api.post(`${one(id)}attempts/`, undefined),
  /** The finished sittings of one assessment, oldest first (to compare them). */
  attemptsOf: (id, { signal } = {}) => api.get(`${one(id)}attempts/`, { signal }),
  /** Every finished sitting, newest first; optionally for one assessment. */
  attempts: ({ assessment = "", page = 1 } = {}, { signal } = {}) => api.get(`/candidate/assessment-attempts/${query({ assessment, page })}`, { signal }),
  progress: ({ signal } = {}) => api.get("/candidate/assessments/progress/", { signal }),

  /** A sitting for the test screen: the questions (no answer key), the saved picks and the time left. */
  attempt: (id, { signal } = {}) => api.get(attempt(id), { signal }),
  /** `answers: [{question_id, selected_index}]`, `selected_index` null clears. 409 `attempt_closed` once the time is up. */
  saveAnswers: (id, answers) => api.put(`${attempt(id)}answers/`, { answers }),
  /** Scores the sitting and returns the report. Repeating it is harmless. */
  submit: (id, answers) => api.post(`${attempt(id)}submit/`, answers && answers.length ? { answers } : {}),
  /** 409 `attempt_in_progress` until the sitting is over. */
  report: (id, { signal } = {}) => api.get(`${attempt(id)}report/`, { signal }),
  retryInsights: (id) => api.post(`${attempt(id)}insights/retry/`, undefined),
};
