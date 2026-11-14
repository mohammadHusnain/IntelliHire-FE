// Mock (practice) interviews, Module 11. A practice interview is a 3-minute live voice call set up from a short
// form (`details`); afterwards the server scores it on interview KPIs and writes the feedback.
import { api } from "./client";

function query(params) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, v);
  const t = q.toString();
  return t ? `?${t}` : "";
}
const one = (id) => `/mock-interviews/${encodeURIComponent(id)}/`;

export const mockInterviewApi = {
  roles: ({ q = "", category = "", page = 1 } = {}, { signal } = {}) =>
    api.get(`/mock-interviews/roles/${query({ q: q.trim(), category, page })}`, { signal }),
  list: ({ status = "", page = 1 } = {}, { signal } = {}) => api.get(`/mock-interviews/${query({ status, page })}`, { signal }),
  /**
   * `{details: {field, role, focus[], experience_level, style, notes}, role_id?, use_cv}`.
   * 409 `session_in_progress` (carries `session_id`) · 429 `daily_limit` (carries `resets_at`) · 400 `cv_missing`.
   */
  create: (body) => api.post("/mock-interviews/", body),
  /** A fresh one-time token for the live call websocket: `{token, seconds}`. */
  liveToken: (id) => api.post(`${one(id)}live/`, undefined),
  /** Deletes every practice session (transcripts and feedback); the day's allowance is not given back. */
  clearAll: () => api.post("/mock-interviews/clear/", undefined),
  get: (id, options) => api.get(one(id), options),
  start: (id) => api.post(`${one(id)}start/`, undefined),
  /** Typed answers only; `turn_index` makes a repeat harmless. 422 `voice_not_available` for audio. */
  answer: (id, turnIndex, text) => api.post(`${one(id)}answer/`, { turn_index: turnIndex, answer_text: text }),
  /** Under 3 answers the session is cancelled; otherwise it finishes with partial feedback. */
  end: (id) => api.post(`${one(id)}end/`, undefined),
  retryFeedback: (id) => api.post(`${one(id)}feedback/retry/`, undefined),
  remove: (id) => api.delete(one(id)),
  progress: (options) => api.get("/mock-interviews/progress/", options),
};
