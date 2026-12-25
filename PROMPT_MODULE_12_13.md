# Prompt — Phase 5 integration of Module 12 + Module 13

Integrate IntelliHire **Module 12 (Talent communities)** + **Module 13 (Platform admin)** in one pass — M13 monitors and moderates M12's objects, so they share fixtures, maps and tests. Spec: `backend/documentation/IntelliHire_Django_Backend_Implementation_Guide_Phase_2.pdf` §12.1–12.7 and §13.1–13.5; read both fully first.

**Phases: plan → implement → test. Stop after the plan for my approval.**

## Precedence
The guide is the spec, but **the built backend wins on any conflict**. Before writing each client, verify endpoints, fields, enums, query params, roles and error codes against `apps/Module12_Communities/` and `apps/Module13_PlatformAdmin/` (`*urls.py, views, serializers, models, permissions`). Known diffs: `users/<id>/detail/` not `users/<id>/`; `companies/<id>/onboarding/` not extended `companies/<id>/`; backend also has undocumented `activity/export/` (CSV) and `activity/<id>/`.

Both backends are built and tested (M12: 6 tables, 24 endpoints, 74 tests; M13: 2 tables, 27 endpoints, 65 tests). Don't rewrite. Touch backend only on a proven defect, and say so.

## Repo
Backend only on `IntelliHire-backend` (worktree `IntelliHire-FE/`). Phase 5 frontend only on `IntelliHire-frontend` (worktree `IntelliHire-FE-frontend/frontend`) — **work there**. The branches diverge and conflict on 11 frontend files; **reconciliation is out of scope** (no merge/rebase/cherry-pick). Modules 1–6, 8, 9, 10 are integrated — read `frontend/docs/PHASE5_MODULE1.md`–`MODULE4.md` and `MODULE6.md`, and copy their conventions.

## Conventions
- API wrappers over the shared client: `src/api/communitiesApi.js`, `candidateCommunitiesApi.js`, `platformAdminApi.js`. `client.js` gives bearer auth, silent refresh, typed `ApiError {status, code, message, fieldErrors, retryAfterSeconds, isNetwork}`.
- Map modules `src/lib/communityMap.js`, `platformMap.js` — enums, labels, limits, server-mirroring validation, role predicates. Copy `src/lib/cvMap.js`.
- Load with `src/hooks/useRemote.js`; no second loading pattern. Share renderers via a `*Parts.jsx` module (see `components/company/cvAnalysisParts.jsx`).
- Demo vs live chosen in `App.jsx` by a **literal** `import.meta.env.VITE_USE_MOCK_API === "true"`. A real build must carry no demo seed — grep `dist/` after building.
- **Never fake data.** No backend source → empty state saying so.
- **Role gating mirrors the server** (never offer what it 403s). §12.1: viewer + recruiter read; HR manager + admin create/edit/archive/remove, invite, approve/reject, remove members, post; candidates use their own endpoints. P2-8: no new role. M13: platform-admin only.
- **Privacy**: candidate search returns name, headline, institution, skills only — never email, phone, CV; only `discoverable=true` + verified email are searchable (P2-9).

## Module 12 — wire all 24 endpoints
Read `company_urls.py` and `candidate_urls.py` and wire every route: company list/create, detail/patch, archive, delete+reason, members, remove member+reason, candidate search, invitations + revoke, join-requests + approve/reject+reason, posts + patch/delete, post responses; candidate discovery, mine, detail, join, leave, feed, respond, invitations + accept/decline.

Screens: `pages/company/CompanyCommunity.jsx` and `pages/candidate/CandidateCommunities.jsx` run on `communityStore` + `data/communitiesData.js` — replace with live versions (`*Live.jsx` pattern). §12.6: add the "Allow companies to find me for communities" switch to candidate settings, bound to `discoverable`.

Must be visible (§12.3–12.4, §12.7):
- Eligibility with **plain-word reasons** on discovery rows and before joining. Ineligible join → stored `auto_rejected`, returns **200 with reasons**: show requirements, not an error.
- Row states: none / pending request / invited / member; invite-only hidden unless invited.
- Errors: member-or-pending 409 · invite-only not invited 404 · non-member post/feed 404 · expired invitation 410 · reject without reason 400.
- An invited candidate failing the filters is still allowed — show the server's warning.
- `member_count` == active memberships. Suspended company → gone from discovery, feed 404. Suspended candidate → cannot join or see posts. Editing filters never removes members. Invite vs request race: first accepted wins.

## Module 13 — wire all 27 endpoints + `POST /api/reports/` + `POST /api/public/report-job/`
Build in §13.4 order: dashboard (with health + alerts) → users & companies detail → jobs & communities monitors → moderation & activity log → AI settings & usage.

Screens: `AdminDashboard(Live)` **synthesises** from company/user counts and prints "Not connected yet" → use `GET /platform-admin/dashboard/`. `AdminUsers` live for M1 only → add detail. `AdminCompanies(Live)` → add `onboarding/`. `AdminManagement`, `AdminCommunities`, `AdminReports`, `AdminSettings` run on local stores → replace entirely.

Must be visible (§13.2, §13.5):
- Moderation resolve: action in the same call, **note required**, reuses the existing per-object service. Target already gone → **dismiss only**.
- Activity log read-only, export only (CSV capped at 5000). Filters: event type, actor, company, target, dates.
- Reports dedupe (same reporter+target within 24 h returns the existing flag) and throttle hard. Add a "Report" button to `ApplyPage` and to community posts.
- Admin cannot suspend themselves or the last active platform admin.
- Prompts: a new version must pass schema validation and keep all previous placeholders; rollback re-activates an earlier one; never show or send API keys.
- AI settings: models validated against the allowed list; surface `400 unknown model`.
- Health: database, storage, Redis/Celery, queued + failed emails, last AI call + hourly failure rate, CPU/memory/disk, open alerts, backup warning if none succeeded in 26 h.
- AI usage with no data → empty rows, so render an empty state. Acknowledging an alert only hides it until the condition returns.

## Phase 1 — Plan, then stop
Per module: endpoint→screen map verified against backend code; new files; changed files; role matrix; every empty state; test list; open questions. Name anything a demo screen shows that the backend cannot supply, and propose removing it rather than faking it.

## Phase 2 — Implement
Module by module in §13.4 order, build green throughout. Write `frontend/docs/PHASE5_MODULE12.md` and `PHASE5_MODULE13.md` in the modules 1–4 house style: scope · run it · how it is wired · decisions · behaviour worth knowing · known limits · manual checklist.

## Phase 3 — Test
**a. Frontend (vitest + MSW).** Style from `src/test/fixtures.js` (`route, json, paged, detail, errors`) and `src/test/utils.jsx` (`renderRoutes`). Fixtures for communities, memberships, invitations, join requests, posts, responses, flags, activity events, health, AI settings. Cover every role path, every error code above (409/404/410/400/429), the eligibility-reasons path, the candidate-search privacy rule, and the empty states.

**b. Backend integration** (pytest-django, PostgreSQL, `AI_PROVIDER=fake`, eager Celery, in-memory email, temp media) in `backend/integration_tests/`:
- **TC-42** filtered community created and listed; ineligible candidates see why.
- **TC-43** member sees a published post in the feed; non-member 404.
- **TC-46** activity log lists registrations/jobs/interviews with type, actor, time; flagging creates a moderation item; resolving records the admin.
- Cross-module: an M13 moderation action on an M12 community really archives/removes it via the existing service and logs the event with the admin as actor.
- Isolation: every company-side endpoint gives Company B 404 on Company A's object; add the new operations to the existing surface sweep.

**c. Database tests — assert at the database, not only through the API:**
- `member_count` == active memberships after approve, accept, leave, remove, and two racing joins. Recompute command: no-op on healthy data, repairs seeded drift.
- Unique constraints: community name per company case-insensitive; one pending invitation per user+community; one `PostResponse` per user+post; `CommunityMembership` unique together.
- Atomicity: a failure mid-approve leaves no membership and an unchanged count.
- Concurrency, real threads, ≥5 repeats: two joins at once; two admins resolving one flag; invite and request accepted together.
- Activity log not editable or deletable via ORM, raw SQL or admin.
- §13.5 indexes on `ActivityEvent(created_at, event_type, company, actor)` exist — show the filtered-log query plan is not a seq scan on a seeded table.
- `makemigrations --check` and `spectacular --validate --fail-on-warn` clean.

## Environment — do not re-derive
Frontend commands in `IntelliHire-FE-frontend/frontend`; backend venv `IntelliHire/venv-backend`. `AI_PROVIDER=fake` by default. Local Redis is 3.0 and **cannot** run Celery's Lua scripts — use filesystem transport or eager mode, and don't claim Redis was exercised. Node 24.14.1's undici breaks `FormData` under MSW (`UND_ERR_REQ_CONTENT_LENGTH_MISMATCH`) — **no multipart tests**. Run vitest with `--testTimeout=20000`: at the 5 s default this machine throws ~18 spurious timeouts. Baseline at that timeout is **771 passed / 8 failed**, the 8 being the undici multipart ones. Report a **delta**, never a green suite.

## Done
All 53 endpoints consumed or justified as unneeded · no local-store data in any M12/M13 screen · role gating matching `permissions.py` · `npm run lint` and `npx vite build` clean · frontend suite with no new failures · backend suite green including TC-42, TC-43, TC-46, isolation, concurrency and database-invariant tests · both docs written. Report honestly what is not done or not verified.
