# IntelliHire portals: redesign plan

Candidate, Company and Admin. **Status:** all phases, 0 to 5, are done.
Public pages stay as they are.

**What this is based on.** Photos of the real portal pages in demo mode and on a real backend, phone views, and the code itself.

**The plan in five lines**

1. Every page follows one recipe today, so the portals look the same and nothing stands out.
2. Fix the shared pieces first. They are used on almost every page, so most of the look changes from about ten files.
3. Then give each portal its own job: Candidate is a **coach**, Company is a **hiring desk**, Admin is a **control room**.
4. Put the work first (what needs me now), and numbers second.
5. No backend, API, login, permission or data change. Only how things look and where they sit.

---

## 1. What is wrong today

### What you see

| # | Problem | Where |
|---|---|---|
| 1 | Same recipe on nearly every page: small uppercase label with a dot, black and orange heading, grey sentence, four equal number boxes with a pink corner, then white cards with an icon | 56 files use the page header, 36 use the number boxes |
| 2 | You cannot tell which portal you are in | All three |
| 3 | Orange is everywhere (sidebar button, header button, heading word, active menu, icons, avatars, charts), so no action looks like the main one | All three |
| 4 | The main button appears twice on one screen | Dashboards, Roles |
| 5 | Number boxes that say nothing (0, "—", one lonely box) push the real work down | Practice history, Moderation, Activity log, Candidates |
| 6 | Work that needs a decision sits low on the page | Admin dashboard: companies to approve are far below the numbers |
| 7 | Chart text is part of the picture, so it grows on wide screens and is too small on phones | Candidate dashboard, Assessments, Coding |
| 8 | The same chart always draws lines at 0, 25, 50, 75, 100. Fine for scores, but nearly empty for small counts | Demo versions of Admin dashboard, Admin reports and Company analytics |
| 9 | Too many controls at once: up to 6 buttons on one role card, up to 8 filters above applicants | Roles, Applicants |
| 10 | A company reads an applicant in the wrong order: CV score and interviews are at the very bottom, after notes and history | Applicant page |
| 11 | Empty pages are a big dashed box and a blank screen | Evaluation, Interviews, Messages, Communities |
| 12 | Developer words shown to users: "Side-by-side API comparison", "backend-calculated stage scores", "STRIPE_SECRET_KEY is empty" | Evaluation, Billing |

### Bugs on phones

- **Profile photo** is stretched into a wide white pill with the camera button far away. Cause: the photo box stretches to full width in a column (`CandidateProfile.jsx:334`).
- **Coding test header** squeezes the title until words break. Cause: title, save status, timer and two buttons share one row (`CodingSolvePage.jsx:240`).
- Number boxes fill the whole first screen. Filters stack as full-width rows. Board columns are cut off.

### Readability

| Text | Contrast now | Needed |
|---|---|---|
| White on the orange button | 3.6 | 4.5 |
| Orange text on the page | 3.5 | 4.5 |
| Active menu item (orange on pink) | 3.3 | 4.5 |
| Light grey text (`stone-400`, 262 uses) | 2.5 | 4.5 |

### Code

| Finding | Count |
|---|---|
| Different text sizes in the portals | 31 |
| Different corner sizes | 11 |
| Buttons whose size is overridden by hand | 152 |
| Hand-made loading spinners | 121 |
| Files with their own copy of a dialog | 11 |
| Raw `<select>` boxes | 48 |
| Pages over 340 lines (real and demo) | 17, the largest 886 |
| Pages that exist twice (demo and real) | 14 pairs |

Two different brand oranges are also in use: `#F04E23` in the portals and `#FF5A1F` on the landing page.

---

## 2. Shared base (all three portals)

This is phase 1. The existing component names and inputs stay, so every page keeps working while the look changes underneath.

### Style rules

| Item | Today | New |
|---|---|---|
| Font | DM Sans | DM Sans, no change |
| Text sizes | 31 | 7: 12, 13, 14, 16, 20, 28, and 40 for a main score |
| Weights | mixed | 400, 500, 600 |
| Orange | two shades | one, `#FF5A1F`, the same as the landing page |
| Main button | white on orange, glow, moving light | black text on orange (contrast 6.4), flat, one per screen |
| Orange text | common | only a darker `#B93A12` (contrast 5.7), for links |
| Text colours | many greys | 3: ink, `#57534E`, `#78716C` |
| Corners | 11 | 3: controls 8, cards 12, dialogs 16 |
| Spacing | mixed | 4px steps: 32 between sections, 20 inside cards, 12 between items |
| Shadows | cards and buttons | only things that float (menus, dialogs) |
| Status colours | green, amber and red typed by hand in about 230 places | 4 named tones used through `Badge` |

The new values apply only inside the portals, through one attribute on the page (`data-area="candidate"`, `"company"` or `"admin"`). 15 files behind the public and login pages share the same button and field classes, and they must not move.

### Pieces to change or add

| Piece | Plan |
|---|---|
| `PageHeader` | One line: title left, one main action right, short sentence only if it helps. The dot label and orange words are no longer drawn |
| `StatTile` | Replaced by `StatStrip`: one row of numbers split by thin lines. No icons, no corner circle, no counting animation. A number with no value is left out |
| `CardHeader` | Title and optional action. No icon box |
| `PageState` (new) | One loading, error, empty and "not allowed" state for every page |
| `FilterBar` (new) | Search, at most two filters visible, the rest behind "Filters". Active filters show as removable chips |
| `Pager` (new) | One "1 to 20 of 64" control. Today each page draws its own |
| `Select`, `Field` (new) | One styled native select and one label, hint and error block |
| `StageStrip` (new) | The hiring stages in one bar. Used by the Company portal and candidate applications |
| `ScoreRuler` (new) | A line with a marker, the same idea as the landing report. 0 to 100 for a whole interview or test, 0 to 10 for one skill, as the backend sends them |
| `TrendChart` | Round axis steps chosen from the data, labels as normal text, fixed height, first and last value always shown |
| `ActionMenu` (new) | "More" menu for rarely used actions |
| `Drawer`, `ActionDialog`, `DataTable`, `Tabs` | Kept, moved from `components/admin` to `components/app` because all portals use them |

### Sidebar and top bar

- No big orange button in the sidebar. The main action lives on the page it belongs to.
- Menu rows 36px. Group names in normal case. The active row is a grey fill with dark text and a small orange mark.
- The menu name, page title and breadcrumb always match. "Accounts" becomes "Users", "Content" becomes "Jobs and communities". Addresses do not change.
- The phone menu keeps working as it does now.

### How the portals differ

| | Candidate: coach | Company: hiring desk | Admin: control room |
|---|---|---|---|
| Question the page answers | What should I do next? | Who needs a decision? | What is waiting, is anything broken? |
| Sidebar | Warm paper | White | Black |
| Page width | 1040, calm | 1440, dense | 1440, dense |
| Row height | 56 | 48 | 44 |
| Own detail | Score ruler and black score tile | Stage strip | Waiting queue and one status line |

---

## 3. Candidate portal (21 pages)

### Dashboard

```
Good to continue, Ayesha                       (no number boxes)
┌───────────────────────────────┬──────────────────────┐
│ NEXT STEP                     │  Last score          │
│ Practise "Structure"          │      72    (black)   │
│ your lowest area, 5.1 of 10   │  ───────●── 0 to 100 │
│ [Start practice]              │  Open report         │
├───────────────────────────────┴──────────────────────┤
│ Score over time (one chart, wide)                    │
├───────────────────────────────┬──────────────────────┤
│ Applications, newest first    │ Finish your profile  │
│ stage strip on each row       │ 2 things left        │
└───────────────────────────────┴──────────────────────┘
```

The next step is chosen from data the page already loads: resume an open session, else finish the profile, else practise the weakest area. The words in capitals above are only labels for this drawing.

### Other pages

| Pages | Purpose and look | Layout |
|---|---|---|
| Interview setup | A short, calm start | Three short groups on one page: Role, Level and style, Extras. Right side: photo and a live summary ("React developer, junior, 3 minutes"). Start button stays visible at the bottom on phones |
| Interview room | Nothing but the talk | Keep the layout. Clean up the header, controls and captions only |
| Interview report, assessment report, coding report | One report family | Black score tile, then ruler rows per skill, then "What to do next" beside strengths, then the full transcript or answers folded by default |
| Practice history | A log, not a dashboard | Chart on top, then rows: role, date, score on a small ruler, open. Delete moves into "More" |
| Assessments, Coding (lists) | Choose a test | Rows with skill, length, level, best score. "Create" is the one main button |
| Assessment and Coding detail | Ready to start? | Rules left, facts and Start in a side panel that stays in view |
| New assessment, New coding | Same form style as interview setup | Two columns: form left, summary right. The right half is empty today |
| Taking a test | Focus | One question, progress on top, question numbers in a side list. Phone: list behind a button |
| Solving code | Focus | Problem left, editor and results right. Phone: tabs for Problem, Code, Results. Header in two rows, so nothing breaks |
| Applications and detail | Where do I stand? | Stage strip on each row. Detail: strip on top, history below, privacy note at the side |
| Profile | One clear form | No orange banner. Photo and name left, form right, "what is missing" as a short list. Save bar stays in view |
| Communities, Community hub, Messages | Places with people | Hub: feed in the middle, members and rules at the side. Messages: list left, talk right; on phones one at a time |
| Settings | Find it fast | Section list left, one section at a time right. Dangerous actions together at the end |

---

## 4. Company portal (18 pages)

### Dashboard

```
Hiring                                        [Post a role]
┌──────────────────────────────────────────────────────┐
│ Applied 24 │ Review 9 │ Shortlist 5 │ Interview 3 │ Selected 1
└──────────────────────────────────────────────────────┘
┌─ Needs you ───────────────────┬─ Closing soon ───────┐
│ 24 new applicants to review > │ React developer  2 d │
│ 2 drafts not published      > │ QA engineer      5 d │
│ 1 invitation not accepted   > │                      │
├─ Newest applicants ───────────┴──────────────────────┤
│ name     role          stage       applied           │
└──────────────────────────────────────────────────────┘
```

Every number here is already in the dashboard response (`pipeline`, `jobs`, `team`, `closingSoon`, `recent`).
Clicking a stage should open the applicants list already filtered. The list cannot do that today, so I would add one small thing: the page reads the stage from its own address (`?stage=`). The API call it then makes is the one it already makes when you pick that filter by hand.

### Applicant page (the most important screen)

```
< Applicants   Sara Khan, React developer    [Move to Interview] [Reject] [More]
[ CV 82 ]──[ Screening 71 ]───[ Technical, not sent ]──[ Decision ]
┌ Evidence ─────────────────────────┬ Side panel ──────┐
│ CV match: met, missing, evidence  │ Contact, CV file │
│ Screening: summary, scores        │ Team notes       │
│ Technical: send or result         │ Status history   │
│ Application answers               │                  │
└───────────────────────────────────┴──────────────────┘
```

The parts and their logic stay the same. Only the order and frame change: evidence first, notes and history at the side. Permission checks stay exactly where they are.
The bar on top needs the results that the three parts load on their own, so that loading moves up one level and is shared. Today the Screening and Technical parts each ask for the same interview list; shared, it is asked once.

### Other pages

| Pages | Purpose and look | Layout |
|---|---|---|
| Roles | A working list | Rows instead of two columns of cards: title, number of applications, deadline, status. (The roles list gives only a total, not a count per stage, so no stage strip here.) Row opens applicants. Edit is visible, the rest goes into "More". Same rules for who sees what |
| Create and edit role | Long form made light | Section list left, form right, save bar that shows "Draft" or "Changes not saved". Existing checks and messages stay |
| Role preview | What candidates see | Page as the candidate sees it, with a thin bar on top: Edit, Copy link, Publish |
| Applicants, all and per role | Fast sorting | `FilterBar`, table by default on wide screens, board as a second view. Bulk actions appear only after a selection. Phone: list with a stage picker, no sideways board |
| CV screening | Ranked list first | Progress as one line, ranking as the main table, threshold as a slider above it, scoring settings in a drawer |
| Interviews | What is planned, what is done | One table. Opening a row uses a side drawer instead of pushing the table apart |
| Evaluation | Compare and decide | One table with a column per stage and a clear total. Weights become one line with "Edit weights". Pick up to 4 and compare side by side |
| Analytics | One main answer | Pipeline as the large chart, roles as a ranked list with thin bars |
| Community, one community, hub | Same family as the candidate hub | Tabs stay: members, requests, invitations, posts. The 886-line file is split by tab |
| Team | Who has access | One table with people and pending invitations. Invite opens a drawer |
| Billing | Clear and calm | Current plan and use on top, plans as a comparison table, payments below. If payments are off, a plain sentence without setting names |
| Settings | Same as candidate settings | Section list left |
| Onboarding, Pending | Welcome | Logo, 3 clear steps, team photo at the side. Pending says what happens next |

---

## 5. Admin portal (8 pages)

### Dashboard

```
Overview                              All systems working   >
┌─ Waiting for you ──────────────┬─ Alerts ─────────────┐
│ Company A   applied 2 days ago │ backup is late       │
│            [Approve] [Reject]  │        [Acknowledge] │
│ 3 open reports               > │                      │
├────────────────────────────────┴──────────────────────┤
│ Users 1,204 │ Companies 38 │ Open roles 61 │ Interviews 30 days 210
├───────────────────────────────────────────────────────┤
│ Applications: 7 days, 30 days, all                    │
└───────────────────────────────────────────────────────┘
```

Names and numbers in all drawings are examples. System health is one sentence when all is well. If something fails, that item opens by itself.

### Other pages

| Pages | Purpose and look | Layout |
|---|---|---|
| Users | Find one person, act safely | Tabs with counts replace the four boxes. Dense table, drawer for detail, actions in "More". Reason still required |
| Companies | Approve or suspend | "Waiting" tab opens first when it has items. Drawer shows the company and the decision buttons together |
| Jobs and communities | Watch and flag | Two tabs, same table and drawer |
| Moderation | Work a queue | List left, item and decision right. After a decision the next item opens. Phone: one at a time |
| Reports | AI use and cost | One large chart, a table by feature below, dates in the filter bar |
| Settings | Careful changes | Section list: Announcement, Models and limits, Prompts. Each has its own save |
| Activity log | Who did what | Tight table: time, person, action, target. Details in a drawer |

---

## 6. Screen sizes

| Size | Rule |
|---|---|
| Desktop, 1200 and up | Full layouts as drawn. Content stays centred on very wide screens |
| Tablet, 768 to 1199 | Side panels move under the main part. Tables hide the least important columns, never the name, status or action |
| Phone, under 768 | One column. First screen shows the main action. Numbers are a small 2 by 2 block. Tables become two-line rows. Filters open from one button. Save and Start stay at the bottom. Touch targets at least 44px |

Checked at 390, 820, 1100, 1440 and 1727 wide.

---

## 7. Logo and images

**Logo**
- Full logo at the top of the sidebar; a light version for the black admin sidebar.
- Only the mark (the "j" with the orange dot) on the page-loading screen, focus screens, and onboarding or pending pages.
- Not inside cards, tables or empty boxes.

**Images: three places, all beside real content**

| Image | Where | Source |
|---|---|---|
| Person in a video interview | Interview setup, right side, desktop and tablet | Already in the project (`photos/video-interview-*`) |
| Team at work | Company onboarding and pending | Already in the project (`photos/team-*`) |
| Small group talking | Communities when empty | One new free photo. I will show you the photo, source and size before downloading |

All use the existing `Photo` component: WebP, several sizes, fixed space so the page does not jump, loaded only when needed. No photos in dashboards, tables, reports or admin, because they would slow down reading. No invented names or quotes beside people.

---

## 8. Code structure

```
components/app/        shared by all portals
  shell/               AppShell, Sidebar, TopBar
  ui/                  PageHeader, StatStrip, PageState, FilterBar, Pager,
                       Select, Field, ActionMenu, Drawer, DataTable, Tabs
  data/                TrendChart, ScoreRuler, StageStrip
components/candidate|company|admin|community/   parts of one portal
pages/                 load data, keep state, place the parts
```

- A page keeps its data loading and state. Its visual blocks move into small parts beside it. Target: under about 250 lines, but only split where a part has its own meaning.
- Files to split: `CompanyCommunityLive` (886), `CompanyCVAnalysis` (722), `CandidateProfile` (640), `InterviewRoom` (615), `CandidateSettings` (439), `AdminUsers` (437), `CompanyJobFormLive` (408).
- `primitives.jsx` keeps its exports during the change, so pages move one by one.
- No new package.

**Dead code, removed in phase 5**
`App.css`, `AnimatedCounter`, `BrandIcons`, `EmptyState` (the old one in `shared`), `ui/button.tsx`, `lib/utils.ts`, `useCounter`, `components.json`, 104 unused style rules, and eight packages nothing used: `@base-ui/react`, `class-variance-authority`, `clsx`, `tailwind-merge`, `shadcn`, `tw-animate-css`, `@fontsource-variable/geist`, `@tailwindcss/vite`. `src/designPhilosophy.md` now describes the new look.

**Gone since:** seven unused pictures, among them `public/favicon.svg` and `public/icons.svg`. The two others are the sources of the landing section "Integrations" (`CONNECT_PLAN.md`).

**Still there, needs an answer before removal:** the demo pages. Demo mode is off (`VITE_USE_MOCK_API=false`).

---

## 9. Speed

| Today | Plan |
|---|---|
| 128 fade-in wrappers, tables fade in row by row, numbers count up | Removed in the portals. Content is simply there |
| Blur behind the top bar and in 18 places | Solid colour |
| Button light sweep, lift and glow | Colour change in 150 ms |
| Progress bars animate their width | No animation, or a cheap scale |
| Code editor file is 728 KB | Loads only on the coding screen and the code report. On the report it becomes a late load, so scores show first |
| 3D and motion files (758 KB and 87 KB) | Must never load inside a portal. Checked in the build |
| Pages load on demand and are fetched early on hover | Kept |

Other rules: drawers and heavy tabs load when opened. Skeletons have the same height as the content, so nothing jumps. Native scrolling only. Motion is only for menus, dialogs and drawers, and it is off when the user asks for less motion.

---

## 10. Backend protection

**Not touched:** the backend folder, `src/api/**`, `src/hooks/useRemote`, stores, `config/pages.js` addresses, `*Gate.jsx` files, login and permission logic, live calls and sockets, form checks, request and response shapes.

**How I prove it**
1. After each phase, a diff list of protected folders must be empty.
2. Existing tests that check requests and permissions must pass without edits. I only edit a test when it looks for old words such as a heading.
3. Before and after: record the API calls of each page on the real backend. Method, address and body must match. The one planned difference is the interview list on the applicant page, asked once instead of twice. If you want zero difference, I leave the two calls as they are. Reading only, unless I use a test account you agree to.
4. Every button that exists today must still exist for the same role, on the page or in "More".

One known text comes from the backend: the Stripe setting name on Billing. I would show our own sentence on screen instead and leave the backend alone. One test checks the old text and would change.

---

## 11. Checklist before each phase is called done

- [ ] Production build works
- [ ] ESLint has no errors
- [ ] TypeScript: there is a config but almost no TypeScript code, so this check proves little. I will say so rather than count it as a pass
- [ ] All unit tests. Starting point: 1,251 of 1,262 pass. 9 upload tests and 2 timing tests are known failures; no new ones allowed
- [ ] Each changed page opened on the real backend: loading, full, empty, error, not allowed
- [ ] API calls the same as before (section 10)
- [ ] Five widths, no sideways scrolling, no cut text
- [ ] Keyboard only: every control reachable, focus visible, dialogs close with Escape
- [ ] Contrast at least 4.5 for text
- [ ] No console errors, no broken images
- [ ] Page files not larger than before; editor and 3D stay out of other pages
- [ ] No unused imports, duplicate parts or dead files left
- [ ] 21st design check on changed files
- [ ] Public pages look exactly the same (photo comparison)

---

## 12. Order of work and files

Each phase ends with the checklist and one local commit. Nothing is pushed until you say so.

| Phase | Work | Main files |
|---|---|---|
| 0 | Finish and save the landing work already in the folder | Landing files from last time |
| 1 | Shared base, sidebar, top bar, charts, phone bugs | `index.css`, `tailwind.config.js`, `app/primitives.jsx`, `admin/primitives.jsx`, `AppShell.jsx`, `HeaderMenus.jsx`, `CommandPalette.jsx`, `ConfirmDialog.jsx`, three `nav.js`, three layouts, new parts from section 2 |
| 2 | Candidate | `pages/candidate/*` (real pages), `components/candidate/**`, `InterviewInsights.jsx` |
| 3 | Company | `pages/company/*` (real pages), `components/company/*`, `components/jobs/*`, `components/applications/*` |
| 4 | Community hub (shared) and Admin | `pages/community/CommunityHubPage.jsx`, `components/community/**`, `pages/admin/*`, `components/admin/*` |
| 5 | Remove dead code, full check of everything | Section 8 list, tests that look for old words, `designPhilosophy.md` |

**Risks**

| Risk | How I handle it |
|---|---|
| Shared styles change the public or login pages | New values only inside the portals, plus photo comparison |
| Dialogs are drawn outside the portal box and miss the new style | The attribute sits on the whole page, not on the box |
| An action gets lost in "More" | Button list per page and role, before and after |
| Tests break because words changed | Only those words are updated, never the data checks |

---

## 13. References and skills

| Reference (21st.dev) | What I take |
|---|---|
| [Workable candidate page](https://21st.dev/ref/live-screen-workable/2fb83395dec8755b) | Stage action on top, team comments in a side panel |
| [Homerun candidate review](https://21st.dev/ref/live-screen-homerun/4ae364c38436e35d) | Stages as a list with the current one marked |
| [Homerun stage settings](https://21st.dev/ref/live-screen-homerun/2ec5a558d4eccb4a) | Section list left, one section right |
| [GitLab requirements list](https://21st.dev/ref/live-screen-git-lab/145e13e475c46b6d) | Quiet menu, tabs with counts, one search row |
| [Approval Queue](https://21st.dev/@my/components/approval-queue) | Waiting items with approve and reject in the row |
| [Audit Log Table](https://21st.dev/@arihantcodes_1f7b8c4d/components/audit-log-table) | Tight log table for Activity log |
| [Records Table](https://21st.dev/@shehryarali8709/components/records-table) | Dense rows, status as dot and word |
| [Udemy create flow](https://21st.dev/ref/live-screen-udemy/1d76e169d55801c0) | One question at a time, clear progress |

I take structure only, not their colours, text or code.

| Skill | Use here |
|---|---|
| unslop | Main guide: numbers without decoration, one accent, one large chart |
| hallmark | Rules for labels, focus, contrast and motion |
| 21st | References above and the final design check |
| hairline | At most one small line drawing for an empty page, only if a photo does not fit |
| Astryx | Not used. It needs a different styling system and a rewrite |
