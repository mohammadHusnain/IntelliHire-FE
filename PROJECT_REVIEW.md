# IntelliHire — full project review (14 Nov 2026)

Reviewed: `IntelliHire-backend` (backend, worktree `IntelliHire-FE/`) and
`IntelliHire-frontend` (frontend integration, worktree `IntelliHire-FE-frontend/`).
Merge base of the two: `cc3edef` "Restructure repository into frontend/ and backend/".

---

## 1. Where the code lives (read this first)

| | `IntelliHire-backend` | `IntelliHire-frontend` |
|---|---|---|
| `backend/` | **all 13 modules**, ~2700 tests, docs | `README.md` only — no backend code |
| `frontend/` | an **older UI snapshot** + a competing set of mockup pages added in `ca89c51` | **all Phase 5 API integration work** (11 commits) |

**Neither branch holds the whole working system.** To run the product end to end today you
need the backend from one worktree and the frontend from the other. That is the single
biggest structural issue to settle before new work.

### Divergence / conflict surface

`ca89c51` ("feat: add tracking reminders, community services, company registration, and
frontend UI pages") is **frontend-only** on the backend branch — its backend half was
actually `7257223`. It added store-driven mockup pages that collide with the real API
versions on the frontend branch. 11 files are modified on both sides of the merge base:

```
frontend/src/App.jsx
frontend/src/components/app/AppShell.jsx
frontend/src/components/candidate/nav.js
frontend/src/components/company/CompanyLayout.jsx
frontend/src/components/company/nav.js
frontend/src/config/routes.js
frontend/src/pages/candidate/CandidateApplications.jsx
frontend/src/pages/company/CompanyCVAnalysis.jsx
frontend/src/pages/company/CompanyCandidates.jsx
frontend/src/pages/company/CompanyCommunity.jsx
frontend/src/pages/company/CompanyEvaluation.jsx
```

Example of the mismatch: `CompanyCVAnalysis.jsx` is 114 LOC reading `useCompanyRecord()`
(local demo store) on the backend branch, and 451 LOC reading `cvAnalysisApi` on the
frontend branch. Same story for `CompanyEvaluation.jsx` and `CandidateApplications.jsx`.

Genuinely *new* pages that exist only on the backend branch and have no counterpart:
`AdminOperations.jsx`, `CompanyInterviews.jsx`, `CandidateInvitedInterview.jsx`,
`CompanyNotifications.jsx`, `vite.preview.config.mjs`.

**Recommendation:** make the frontend branch the source of truth for `frontend/`, merge the
backend branch into it taking "ours" for those 11 files, then bring the 5 new-only files
across as *mockups still to be connected*, not as finished screens.

---

## 2. Backend — 13 modules, all built

All on `IntelliHire-backend`. Django + DRF + Celery + PostgreSQL, drf-spectacular schema,
~179 API operations classified by the surface sweep, ~2703 tests reported passing at
`2604478`. Two commits land after the Module 13 record in `DEVELOPMENT_PROGRESS.md` and are
**not documented there**: `7257223` (notification preferences + producers, migration
`foundation.0002`, `GET/PUT /api/notifications/preferences/`) and `ca89c51` (frontend only).

| # | App folder | Tables | Endpoints | Notes |
|---|---|---|---|---|
| 1 | `Module1_Authentication` | accounts | 17 + 3 platform | JWT with rotation, email verify, CV upload/extract, candidate profile, platform suspend/reactivate |
| 2 | `Module2_CompanyManagement` | companies | 15 | Registration → admin review (approve/reject/suspend/reactivate) → resubmission, members, staff invitations |
| 3 | `Module3_JobPosting` | jobs | 14 | Draft→open→closed state machine with DB constraints, custom form builder, permanent slug, `close_expired_jobs` command |
| 4 | `Module4_ApplicationManagement` | applications | 8 | Public apply with dynamic validation, 7 statuses + history, private file storage, notes, CSV export |
| 5 | `Module5_Foundation` | 7 + 1 | 5 | Notifications, durable email outbox, append-only activity log, AI provider wrapper (fake / OpenAI), prompt templates, system alerts, 6 beat tasks |
| 6 | `Module6_CVAnalysis` | 3 | 7 | Scoring pipeline, ranking, threshold shortlisting, per-job screening config |
| 7 | `Module7_Interviews` | 3 | 12 | Interview engine (open/start/answer/finish/resume), 69-question seeded bank, invites + private token links, HR actions, durable evaluation task, 5-min sweep |
| 8 | `Module8_TechnicalInterview` | 0 | 0 | Registers technical rules into the M7 `kinds` registry; auto-invite after a screening `advance` |
| 9 | `Module9_Evaluation` | 3 | 9 | Per-job weights, composite score, AI report (guarded by code), ranking, compare, append-only HR decision log, candidate email, reportlab PDF |
| 10 | `Module10_Tracking` | 0 | 7 | 4-stage candidate tracker, hashed tracking token, lost-link flow, 48 h reminder sweep, account linking on email verify |
| 11 | `Module11_MockInterview` | 2 | 8 | 25-role catalog, thin layer over the M7 engine, limits (1 open / 5 a day), feedback, progress, history, real delete |
| 12 | `Module12_Communities` | 6 | 24 | Eligibility rules, discovery, join/review/invite, members, posts + member feed, batched notifications, 15-min sweep |
| 13 | `Module13_PlatformAdmin` | 2 | 27 | Dashboard, user/company detail, job & community monitors, flags + moderation queue, activity log + CSV, health (psutil), alerts, AI settings, prompt versions + rollback, AI usage, public report forms |

### Backend caveats that matter for the next phase

- **Every AI hook is a fake.** Module 7's four hooks (question generation, answer scoring,
  report writing, transcription) return fixed values. Nothing in Modules 7, 8, 9 or 11 has
  ever seen real model output. Scores, recommendations, reports and mock feedback are all
  placeholder numbers. Merging the real LLM code into `ai_hooks.py` (guide §7.5) is the
  largest outstanding backend task, and it gates the prompt-injection, question-relevance,
  scoring-consistency and transcription tests, all marked "after merge".
- `AI_PROVIDER` defaults to `fake`; production settings refuse to boot without
  `AI_PROVIDER=openai` + `OPENAI_API_KEY`. The OpenAI adapter has never made a real call.
- **Local Redis is 3.0** and cannot run Celery's Lua scripts, so Modules 7–13 were verified
  against Celery's **filesystem transport**, not Redis. Redis-specific behaviour is unverified.
  Those runs also used PostgreSQL 14 while the guide targets 16.
- Storage is a **local private folder**. The Azure Blob / SAS option is unbuilt (Q3 open).
- SMTP delivery and Celery **beat scheduling in production are not set up** (Q3/Q23 open).
  `close_expired_jobs` and the sweeps exist as commands/tasks with no scheduler.
- Module 12 staff search and `skill_match` ordering filter in Python over 500/2000 rows.
- Module 13 health is one broker ping + the M5 heartbeat + psutil; CSV export caps at 5000 rows.

---

## 3. Frontend — React 19 + Vite + Tailwind + zustand

Worktree `IntelliHire-FE-frontend/frontend`. One fetch/XHR client (`src/api/client.js`) with
bearer auth, single-flight silent refresh behind a cross-tab lock, one retry, and a typed
`ApiError` (`status, code, message, fieldErrors, retryAfterSeconds, isNetwork`).

Mode switch: `VITE_USE_MOCK_API`. `false` (default) = real backend, and a production build
strips every demo account/credential/seed by literal env check. `true` = the old in-browser
demo for every screen. Several pages are selected in `App.jsx` by that literal check so the
unused variant is dropped from the bundle: `CompanyDashboard(Live)`, `CompanyTeam(Live)`,
`CompanyJobs(Live)`, `CompanyJobCreate`→`CompanyJobFormLive`, `CompanyJobPreview(Live)`,
`CompanyCandidates`/`CompanyAllCandidates`→`CompanyApplicantsLive`,
`CompanyCandidateProfile`→`CompanyApplicantLive`, `CompanyAnalytics(Live)`,
`AdminDashboard(Live)`, `AdminCompanies(Live)`.

Shared mapping layer: `lib/authMap.js`, `companyMap.js`, `jobMap.js`, `applicationMap.js`.
Shared loader: `hooks/useRemote.js` (cancels superseded requests, keeps last good data).
Gates: `CandidateGate` (loads the server profile before any candidate page), `CompanyGate`
(loads the company profile, shows `CompanyBlocked` on 403 and re-reads `/auth/me/` to explain
whether the company or the member is blocked).

`npx vite build` — **passes** (7.8 s).

---

## 4. Integration status, module by module

Legend: **Done** = every endpoint the screens need is wired · **Partial** = wired with named
gaps · **None** = screens still run on the local demo store.

| Module | FE API client | Screens | Status |
|---|---|---|---|
| 1 Auth & profile | `authApi`, `profileApi`, `usersApi`, `tokenStorage`, `client` | Login, Register (candidate + company), VerifyEmail, ResetPassword, AcceptInvite, CandidateProfile, CandidateSettings, AdminUsers | **Done** — `docs/PHASE5_MODULE1.md`, e2e 20/20 |
| 2 Company mgmt | `companyApi`, `platformCompaniesApi`, `invitationsApi` | CompanyDashboardLive, CompanyTeamLive, CompanySettings, CompanyOnboarding, AdminCompaniesLive, AdminDashboardLive, ResubmitCompanyPage | **Done** — `docs/PHASE5_MODULE2.md`, e2e 23 steps |
| 3 Jobs & form | `jobsApi`, `jobFieldsApi`, `publicJobsApi` | CompanyJobsLive, CompanyJobFormLive (+ ApplicationFormBuilder), CompanyJobPreviewLive, public ApplyPage | **Done** — `docs/PHASE5_MODULE3.md`, e2e 23 steps |
| 4 Applications | `applicationsApi` | CompanyApplicantsLive (board + list), CompanyApplicantLive, CompanyAnalyticsLive, sidebar review badge | **Done** — `docs/PHASE5_MODULE4.md`, e2e 22 steps |
| 5 Notifications | `notificationsApi` (5/5) | `ServerNotifications` bell in all three shells, `LiveNotificationPreferences` in candidate + company settings | **Done**, but **no doc and no e2e** |
| 6 CV analysis | `cvAnalysisApi` (5/7) | `CompanyCVAnalysis` at `/company/jobs/:id/cv-analysis` — config, progress, ranking, threshold preview + apply, per-application analysis | **Partial** |
| 7 Interviews | `interviewsApi` (10/12) | public `InterviewRoom` at `/interview/:token`, `TechnicalInterviewPanel` on the applicant profile | **Partial** |
| 8 Technical interview | via `interviewsApi` | `TechnicalInterviewPanel`: invite with admin/HR override, resend, extend, cancel, re-evaluate, report view | **Done** (no doc, no e2e) |
| 9 Evaluation | `evaluationApi` (8/8) | `CompanyEvaluation` at `/company/evaluation` — weights, ranking, compare, detail, decisions, decide, generate report, PDF | **Done**, but **no doc and no e2e** |
| 10 Tracking | `trackingApi` (7/7) | `CandidateApplications` (+ `:id`), `CandidateApplicationOverview` on the dashboard, public `TrackingPage` at `/track/:token` and `/track/request-link` | **Done**, but **no doc and no e2e** |
| 11 Mock interview | **none** | `InterviewSetup`, `InterviewRoom` practice mode, `InterviewReport`, `CandidateReports` — all on a **local question bank and local scoring** (`lib/interview/questionBank.js`, `lib/interview/evaluate.js`) | **None** — 8 endpoints unused |
| 12 Communities | **none** | `CompanyCommunity`, `CandidateCommunities`, `AdminCommunities` — all on `communityStore` + `data/communitiesData.js` | **None** — 24 endpoints unused |
| 13 Platform admin | **none** | `AdminDashboardLive` synthesises the dashboard from `platform-admin/companies` + `platform-admin/users` counts and prints "Not connected yet" for the rest. `AdminReports`, `AdminSettings`, `AdminManagement`, `AdminCommunities` run on `platformStore` / `auditStore` / `communityStore` | **None** — 27 endpoints unused, incl. `/platform-admin/dashboard/` and `/health/` |

So, against your estimate of "1–6, 8 and 9 partially": **1–5, 8, 9 and 10 are in fact fully
wired; 6 and 7 are the partial ones; 11, 12 and 13 are untouched.**

### Named gaps inside the partial modules

**Module 6 (CV analysis)**
- `POST /api/jobs/<id>/cv-screening/run/` — no UI to kick off a batch analysis run.
- `POST /api/applications/<id>/cv-analysis/rerun/` — no "re-analyse this CV" button.
- `invite_on_shortlist` is displayed read-only; there is no toggle.
- Stale copy at `CompanyCVAnalysis.jsx:215`: still renders "Configured · Module 7 pending".
  Module 7 exists now, so that label is wrong.

**Module 7 (interviews)**
- No **screening invite** UI anywhere. `interviewsApi.invite` is only ever called with
  `kind: "technical"`. A screening interview can therefore only start via Module 6's
  threshold shortlist or a direct API call — HR cannot invite one from a screen.
- `GET /api/jobs/<id>/interviews/` (the job-level interview list) is unused; there is no
  per-role interview overview. The backend branch's unconnected `CompanyInterviews.jsx`
  mockup looks like it was meant for exactly this.
- Candidate-side interview access works **only through Module 10's tracking screens**
  (pending invitation + "get a fresh link"); there is no candidate interviews list.

---

## 5. Test and tooling state (measured today)

**Frontend unit/integration:** `vitest run` → **683 passed, 45 failed, 58 files (19 failed)**,
220 s. The Module 4 doc claims 680 green, so the regressions arrived with the undocumented
Modules 5–10 commits and/or the toolchain. Triage of the 45:

- **18 × `Test timed out in 5000ms`** — almost certainly machine speed, not logic. Vitest
  itself reports jsdom was created **58 times, 488 s = 35 % of tracked time**. Fix first:
  raise `testTimeout`, and set `pool: 'vmThreads'` or `isolate: false`.
- **~8 × multipart upload failures** — `RequestContentLengthMismatchError` /
  `UND_ERR_REQ_CONTENT_LENGTH_MISMATCH` / `Premature close` in `RegisterPage` (CV upload) and
  `ApplyPage` (file answers). This is **Node 24.14.1's undici vs MSW FormData**, not app code.
  Pin Node 20 or 22 LTS, or upgrade MSW.
- **~6 genuine-looking assertion failures** worth real investigation:
  `CompanyJobFormLive` ("Maximum must be at least the minimum" never rendered),
  `CompanyApplicantLive` notes (button `/Sara Malik/` not found),
  `CompanyEvaluation` (server ranking / partial-stage rendering),
  `CompanySettings` + `CandidateSettings` change-password redirects,
  plus 3 × `AssertionError [ERR_ASSERTION]`.

**Frontend e2e:** scripts exist for **modules 1–4 only** (`e2e`, `e2e:module2`, `e2e:module3`,
`e2e:module4`) plus `e2e:routes`. **Nothing covers 5–10.** All need a fresh throwaway database
and raised backend throttles.

**Backend:** ~2703 tests reported green at `2604478`; not re-run here (needs PostgreSQL and the
venv at `../venv-backend`). `makemigrations --check` clean, zero schema warnings. One known
flake: a Module 3 slug race that passes on rerun.

**Lint/build:** `vite build` passes. `npm run lint` not run here.

---

## 6. Open decisions blocking "proper" work

1. **Branch strategy.** One integration branch, or keep two and merge per module? Until this
   is settled every frontend change risks landing on the wrong `frontend/`.
2. **Q3 — deployment target and storage.** Local private folder vs Azure Blob + SAS. Blocks
   CV / logo / avatar URLs, the `/media` dev proxy, and signed downloads.
3. **Q23 — scheduling.** Where Celery beat and `close_expired_jobs` actually run.
4. **Redis.** 3.0 locally is too old for Celery; Docker was not running during the backend
   verification runs, so no run has used a real Redis broker.
5. **LLM merge (§7.5).** Four hooks in `Module7_Interviews/ai_hooks.py`, plus calibrating
   `CV_SEMANTIC_LOW/HIGH` on real anonymised CVs and tuning the `cv_extract` / `cv_explain`
   prompts. Everything the product sells — scores, reports, mock feedback — is fake until
   this lands.
6. **SMTP.** Console backend everywhere; no real delivery has been exercised.

---

## 7. Suggested order of work

1. **Reconcile the branches** (§1) and write down which `frontend/` wins. Non-negotiable
   first step.
2. **Fix the test toolchain**: pin Node LTS, raise `testTimeout`, change the vitest pool.
   Then re-run and see what genuinely fails.
3. **Fix the ~6 real test failures** in the module 3, 4 and 9 screens.
4. **Back-fill docs + e2e for modules 5, 8, 9 and 10** — they are integrated but
   undocumented and never verified against a real backend, unlike 1–4.
5. **Close the module 6 and 7 gaps**: screening invite UI, batch run, CV re-analyse,
   `invite_on_shortlist` toggle, job-level interview list, and the stale label.
6. **Integrate module 13** (platform admin) — the largest single win: 27 live endpoints
   replacing four screens of local-store theatre, including a real admin dashboard and health.
7. **Integrate module 12** (communities) — 24 endpoints, three screens.
8. **Integrate module 11** (mock interview) — replace the local question bank and local
   scoring with the backend engine.
9. **Merge the LLM hooks** and run the "after merge" test cases.
10. **Answer Q3/Q23 and deploy.**
