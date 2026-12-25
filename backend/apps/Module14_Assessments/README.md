# Module 14 — AI-powered dynamic assessments

Django app label `assessments` · API under `/api/candidate/assessments/…` and `/api/candidate/assessment-attempts/…` · candidate only (JWT): company and platform accounts get 403, someone else's record is 404.

A candidate builds a multiple-choice test for a role (title, role, optional job description, skills, difficulty, number of questions, time allowed, extra instructions). The AI writes the questions, the candidate sits the test against a server-owned timer, the server scores it, and a report explains every answer and what to study next.

| Area | Where |
|---|---|
| Models: `Assessment`, `AssessmentQuestion`, `AssessmentAttempt`, `AttemptAnswer` | `models.py`, `migrations/` (`0002` seeds the two prompts) |
| Configuration, AI question generation, retry, delete | `services/generation.py` |
| Question validation (shape, four distinct options, no "all of the above", duplicates, shuffle) | `services/validation.py` |
| Timer, saving answers, submit, expiry, sweep | `services/attempts.py` |
| Scoring, skill breakdown, next difficulty (no AI) | `services/scoring.py` |
| AI feedback on a result (strengths, weaknesses, advice) | `services/insights.py` |
| What the candidate sees: rows, sitting, report, progress | `services/history.py` |
| Prompt templates | `prompts.py` |
| API | `views.py`, `serializers.py`, `urls.py` |
| Background jobs (`assessments.generate`, `assessments.insights`, `assessments.sweep`) | `tasks.py` |
| Tests | `tests/` |

Rules worth knowing
- **The answer key never leaves the server during a sitting.** `history.attempt_payload` (a sitting in progress) and `history.report` (a submitted one) are separate shapes with no shared code path; a test walks every response of an open sitting and checks the key and the explanations are absent.
- **The server owns the clock.** The deadline is fixed when the candidate presses Start (not when the questions were written). Picks arriving after the deadline plus 5 seconds are refused (409 `attempt_closed`); a sitting whose time is up is closed and scored by whoever looks at it first: the candidate's next request or the 5-minute sweep. A closed tab cannot keep a test open.
- **Scoring is arithmetic.** One mark per correct answer; unanswered questions count against the percentage but are reported apart; the numbers are frozen at submission. The AI writes only the questions, the explanations and the words about a result, and the next difficulty is decided in code.
- **The report is complete without the AI.** The feedback runs after the numbers (`insights_status`); if it fails the score, the review and the skill breakdown are all there and the candidate can ask again.
- **A long test is several small calls** (`ASSESSMENT_BATCH_SIZE`), validated and de-duplicated in code, with top-ups until it is full or `ASSESSMENT_MAX_ROUNDS` is spent. A test is offered with fewer questions than asked for only if at least 70% were written.
- **Candidate text is data.** The job description and instructions go into the prompt inside fenced blocks (`wrap_untrusted`); the model is never told who the candidate is.
- **One at a time, ten a day.** A partial unique index allows one assessment being written per candidate; `ASSESSMENTS_PER_DAY` (default 10) is counted over a rolling 24 hours, and a deleted assessment still counts.
- **Delete means delete.** The questions, every attempt and the text the candidate wrote go; an empty hidden shell stays.

Local development: `CELERY_TASK_ALWAYS_EAGER=true` writes the questions inside the request (no Redis needed). With a real worker the create call answers at once and the page polls the assessment until it is `ready`.

Contracts: `documentation/API_CONTRACTS.md` (Module 14). Decisions: D-158 to D-166.

Run only this module's tests: `python -m pytest apps/Module14_Assessments`
