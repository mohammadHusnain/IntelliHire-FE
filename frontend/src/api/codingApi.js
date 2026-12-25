// AI-powered coding challenges, Module 15: a candidate picks a language and a level, the AI writes a problem with tests,
// the candidate writes and runs code in the browser editor against a server-owned timer, and the server grades the
// submission against every test (hidden ones included). Nothing here grades: hidden tests, the reference solution and
// the score all live on the server, and a sitting never carries them.
import { api } from "./client";

function query(params) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, v);
  const t = q.toString();
  return t ? `?${t}` : "";
}
const one = (id) => `/candidate/coding/challenges/${encodeURIComponent(id)}/`;
const attempt = (id) => `/candidate/coding/attempts/${encodeURIComponent(id)}/`;

export const codingApi = {
  /** `{execution_ready, execution_error, languages: [{id, label, editor, starter, available}]}`. */
  languages: ({ signal } = {}) => api.get("/candidate/coding/languages/", { signal }),
  /** `status`: generating | failed | not_started | in_progress | completed. */
  list: ({ status = "", language = "", q = "", page = 1 } = {}, { signal } = {}) =>
    api.get(`/candidate/coding/challenges/${query({ status, language, q: q.trim(), page })}`, { signal }),
  /**
   * `{language, difficulty, kind, topic, notes, duration_minutes}`. The problem is written in the background: poll `get`
   * until `generation_status` is `ready` or `failed`. 409 `generation_in_progress` (carries `challenge_id`) · 429 the
   * daily limit (the client reports every 429 with code `throttled`: check `status`).
   */
  create: (body) => api.post("/candidate/coding/challenges/", body),
  get: (id, { signal } = {}) => api.get(one(id), { signal }),
  remove: (id) => api.delete(one(id)),
  /** Write the problem again after a failure. */
  regenerate: (id) => api.post(`${one(id)}regenerate/`, undefined),
  /** Starts the countdown (or resumes the open sitting). 201 new · 200 resumed · 409 `challenge_not_ready`. */
  start: (id) => api.post(`${one(id)}attempts/`, undefined),
  /** The finished sittings of one challenge, oldest first. */
  attemptsOf: (id, { signal } = {}) => api.get(`${one(id)}attempts/`, { signal }),
  /** Every finished sitting, newest first. */
  attempts: ({ challenge = "", language = "", page = 1 } = {}, { signal } = {}) => api.get(`/candidate/coding/attempts/${query({ challenge, language, page })}`, { signal }),
  progress: ({ signal } = {}) => api.get("/candidate/coding/progress/", { signal }),

  /** A sitting for the editor: the problem (visible tests only), the saved code and the time left. */
  attempt: (id, { signal } = {}) => api.get(attempt(id), { signal }),
  /** Save the editor's content. 409 `attempt_closed` once the time is up. */
  saveCode: (id, code) => api.put(`${attempt(id)}code/`, { code }),
  /**
   * Run on the visible tests, or on `stdin` (custom input) when it is given. 409 `attempt_closed` | `run_limit` ·
   * 503 when no sandbox is available (the code field says which).
   */
  run: (id, code, stdin) => api.post(`${attempt(id)}run/`, stdin === undefined ? { code } : { code, stdin }),
  /** Freezes the code and starts grading; the report comes back with `grading_status: "grading"`. Repeating it is harmless. */
  submit: (id, code) => api.post(`${attempt(id)}submit/`, code === undefined ? {} : { code }),
  /** 409 `attempt_in_progress` until the sitting is over. Poll while `grading_status` or `insights_status` is `generating`/`grading`. */
  report: (id, { signal } = {}) => api.get(`${attempt(id)}report/`, { signal }),
  retryGrading: (id) => api.post(`${attempt(id)}grading/retry/`, undefined),
  retryInsights: (id) => api.post(`${attempt(id)}insights/retry/`, undefined),
};
