# Module 15 — AI-powered coding challenges

Django app label `coding` · API under `/api/candidate/coding/…` · candidate only (JWT): company and platform accounts get 403, someone else's record is 404.

A candidate picks a language (Python, JavaScript, TypeScript, Java, C++, SQL), a level, a kind of problem and a time. The AI writes a problem with tests; the candidate writes and runs code in a browser editor against a server-owned timer; on submit the server runs every test, hidden ones included, scores the result, and a report shows the code, the tests, the speed and a review with ideas to improve.

| Area | Where |
|---|---|
| Models: `CodingChallenge`, `CodingTestCase`, `CodingAttempt`, `CodingRun` | `models.py`, `migrations/` (`0002` seeds the two prompts) |
| Supported languages, editor modes, starter code, Judge0 ids | `languages.py` |
| Running code: `judge0` (production), `local` (development only), `fake` (tests), the SQL harness | `execution/` |
| Writing a problem (model calls, up to `CODING_MAX_ROUNDS`) and checking it | `services/generation.py`, `services/problem.py` |
| Comparing output (whitespace rules, SQL row order) | `services/compare.py` |
| Run on visible tests / custom input | `services/running.py` |
| Timer, saving code, submit, expiry, sweep | `services/attempts.py` |
| Grading on every test, score, performance rating, next difficulty (no AI) | `services/grading.py` |
| AI review of a submission | `services/insights.py` |
| What the candidate sees: rows, sitting, report, progress | `services/history.py` |
| Queueing background work | `services/dispatch.py` |
| Prompt templates | `prompts.py` |
| API | `views.py`, `serializers.py`, `urls.py` |
| Background jobs (`coding.generate`, `coding.grade`, `coding.insights`, `coding.sweep`) | `tasks.py` |
| Tests | `tests/` |

Rules worth knowing
- **Running untrusted code is the dangerous part.** `CODE_EXEC_BACKEND` selects the runner. `judge0` talks to a Judge0 service (`JUDGE0_URL`, optional `JUDGE0_TOKEN`) and is what production must use. `local` runs a child process with a scrubbed environment, a timeout, an output cap and a process-tree kill, but **it is not a sandbox**: it can read the server's files and use its network. It refuses to run unless `CODE_EXEC_ALLOW_LOCAL` is true, which defaults to DEBUG only. With no usable runner, `GET languages/` reports `execution_ready: false` and creating a challenge fails with a clear code.
- **Expected outputs are computed, not written by the model.** The model supplies a Python reference solution and test inputs; the server runs the reference to get each expected output and keeps a test only if the model's own expectation agrees. At least `CODING_MIN_TESTS` good tests are needed (2 to 3 visible, the rest hidden) and the starter code must not already pass them, or the problem is rejected (`invalid_problem`).
- **Hidden tests and the reference solution never leave the server.** `history.attempt_payload` (a sitting) carries only the visible tests; a stored result for a hidden test keeps its verdict, time and memory and nothing else, and the report shows it that way. Tests walk every response of an open sitting to check.
- **The server owns the clock.** The deadline is fixed when the candidate presses Start. Saves, runs and the submit arriving up to `CODING_SUBMIT_GRACE_SECONDS` late still count; a sitting whose time is up is closed and submitted with the saved code by the next request that sees it or by the 5-minute sweep.
- **The score is arithmetic**: the percentage of tests passed. The AI cannot change it. Performance is rated from the slowest test against the time limit; the next difficulty is decided in code (80% or more up, under 40% down).
- **The report is complete without the AI.** Grading and the review are separate background steps (`grading_status`, `insights_status`); if the review fails the numbers and the code are all there and the candidate can ask again.
- **Candidate text is data.** The topic and notes go into the prompt inside fenced blocks (`wrap_untrusted`), and the submitted code is sent to the reviewer the same way.
- **Limits.** One challenge being written per candidate; `CODING_CHALLENGES_PER_DAY` (15) over a rolling 24 hours, deleted ones still counting; `CODING_MAX_RUNS` (60) per sitting; code capped at `CODING_MAX_CODE_CHARS`, output at `CODING_MAX_OUTPUT_CHARS`.
- **Delete means delete.** The problem, tests, attempts and runs go; an empty hidden shell stays.

Honest limits: the Judge0 client has not been run against a live service; TypeScript is run by Node's type stripping, so type errors are not reported; time and memory are indicative; the prompts have been exercised against the fake provider only.

Local development: set `CELERY_TASK_ALWAYS_EAGER=true` (no Redis needed) and, to run code on your own machine, `CODE_EXEC_BACKEND=local` and `CODE_EXEC_ALLOW_LOCAL=true`. You need the interpreters on the PATH: `python`, `node` (22.6+ for TypeScript), a JDK for Java, `g++` for C++; SQL uses Python's built-in SQLite.

Contracts: `documentation/API_CONTRACTS.md` (Module 15). Decisions: D-167 to D-177.

Run only this module's tests: `python -m pytest apps/Module15_CodingChallenges`
