# IntelliHire landing page: full section plan

Status: **built** on 25 December 2026, all stages and the film. Not committed or pushed.
Work folder when you approve: `IntelliHire-FE-main/frontend` (branch `main`).
Reference: https://bugbutton.vercel.app/ (studied on desktop, 1536 × 730; I did not check its phone version).

---

## 1. What BugButton really does

I scrolled the whole page, measured it, and read its public page files.

| Thing | What they do | What we take |
|---|---|---|
| Font | DM Sans, weight 500, black on white | Already ours (DM Sans) |
| Sizes | Hero 200px, section heading 80px, statement 100px, step heading 48px, card title 24px | Same scale, smaller on small screens |
| Colour | Black and white, **one** green used for a dot, an underline and the 3D object | Same rule with our orange |
| Buttons | Black pill, white text | Same. Orange stops being a button colour |
| Headings | Words rise one by one, slightly turned, grey to black, then a coloured dot lands | Same behaviour |
| Hero | Wire 3D slash through the headline, dots burst from the mouse, grid floor in perspective | Same idea with **our CV sheet** |
| Film | Starts full width, shrinks while you scroll, parks beside the giant next headline | Same, with our own film |
| Cards | 3 cards side by side, each holding a **small working piece of the product** on a grey panel | Same panels, but stacked (see note) |
| The loop | Section locks on screen; centre circle stays, things around it change; 01 to 04 bar on the right | Same for our 6 hiring steps |
| Footer | White, simple columns, then a dotted "printed" green landscape that moves slowly | Same style, our own picture |
| Tools | three.js, GSAP and Lenis (smooth scroll) | three.js (already in), Motion (already in), Lenis. **No GSAP needed** |

**Note on card stacking:** BugButton does not stack its cards, they sit side by side. You asked for stacking, so I add it to "Both sides". Behaviour references: [Scroll Stacking Cards](https://21st.dev/@kedhareswer/components/tilt-stack-scroll) and [Scroll Stacking Cards 2](https://21st.dev/@aakashmehra/components/scroll-stacking-cards). Panel references: [GitBook](https://21st.dev/community/sites?site=www.gitbook.com&section=03-section), [Balsamiq](https://21st.dev/community/sites?site=balsamiq.com&section=05-section).

**What we do not take:** their logo, words, film, colours, pictures or code. Also not their "Builders" quotes: we have no real customer quotes, so we show none.

---

## 2. Rules for every section

**Look**
- Background `#FAFAF8`, white cards, ink `#0A0A0A`, hairlines at 10% black, orange `#FF5A1F`.
- Orange only for: the end dot, underlines, the active step, the 3D sheet, chart highlights.
- Large orange words use `#F2541C` (readable). White text never sits on orange.
- Card: 12px corners, 1px line, 20px padding, **no shadow**. Inside it, a grey panel (`#F1F0ED`, 8px corners) holding the product piece. Only the product piece has a soft shadow.
- Every section opens with the small pill: orange dot + section name.
- Where the design skills disagree with BugButton on looks, BugButton wins. On honesty, reading contrast and accessibility, the skills win.

**Movement**
- One main curve (our existing `EASE`), words 0.07s apart, about 0.7s each.
- Only move and fade. Never animate width or height, so it stays smooth.
- Each entrance plays once. Scroll-linked parts run forwards and backwards.
- Anything that moves on its own for more than 5 seconds has a pause button and stops when off screen.
- "Reduced motion" setting: everything is shown still, nothing locks.
- Lock (pinned) sections only on screens at least 1024px wide and 640px tall. Below that they become normal lists.

**Content**
- All text, counts and scores come from our own code. Sample people are marked "Sample data".
- No invented customers, quotes, logos or results.

---

## 3. Page order

| # | Section | Main moment | Built with |
|---|---|---|---|
| 0 | Header | Hides going down, returns going up | CSS + Motion |
| 1 | Hero | CV sheet rises through the headline | **three.js** |
| 2 | Role strip | 34 role names sliding by | CSS |
| 3 | Roles | 12 cards, each with its own work sample | SVG |
| 4 | Both sides | 3 big cards that stack | Motion + sticky |
| 5 | Report | Camera moves around a real sample report | Motion + sticky |
| 6 | Film | Our film shrinks into a giant headline | SVG + Motion |
| 7 | Numbers | Real product numbers | CSS |
| 8 | How it works | Locked 6-step diagram | SVG + Motion |
| 9 | Principles | Statement lights up word by word | Motion |
| 10 | Coverage | **CV tray** with 34 cards | Hairline line figure |
| 11 | FAQ | Big clean rows | CSS |
| 12 | Final call | Black band | Motion |
| 13 | Footer | Moving orange "voice hills" | 2D canvas |

Demo video is **not** in the list: the file you have is BugButton's own film. It gets a place when you record IntelliHire (15 to 25 seconds, at least 1440px wide, no real people's data).

---

## 4. Each section in detail

### 0. Header

**Problem now:** a full white bar with a progress line sits over everything, so the hero feels boxed in.
**BugButton:** no bar over the hero, small capital links, and after you scroll it shortens to three items.

**Ours**
- Over the hero: transparent. Logo left; Roles, Platform, Report, How it works, FAQ in the middle; Log in and Get started (orange underline) right.
- After the hero: middle links fold away, a **Menu** button appears.
- Scroll down: header slides away. Scroll up: slides back. Never hides while a menu or keyboard focus is inside it.
- Over the black band it switches to white text.
- The error pages (404 and similar) use the same header, so there it stays in its plain solid form.

**Phone:** logo, Get started, Menu. Menu fills the screen with 32px links.
**Files:** `PublicNavbar.jsx`, `landing.css`.
**Done when:** existing navbar tests pass, plus new ones for hide/show and focus.

---

### 1. Hero and headline

**Problem now:** good 3D, but it sits in the right corner and the headline does not touch it. On BugButton the object and the headline are one picture.

```
 logo        Roles  Platform  Report  How it works  FAQ       Log in  Get started

                   Interviews /that/
                 find real / talent/ .
              Practise the interview for the role you want,
                   or let AI run your first rounds.
   Pick a role ~~>  [ Data Analyst                Start practising -> ]
                        Hiring? Post a role
      __ __ __ __ __ __  desk of CVs in perspective  __ __ __ __ __ __
```
(the `/ /` marks the CV sheet leaning through the words)

**Content:** same words as today. "Interviews that find real talent", same sentence, same role search, same "Post a role" link.

**Layout**
- Headline centred, 2 lines, about 133px at 1280 wide and up to 148px on large screens.
- Headline, sentence and search all visible at 1280 × 800 without scrolling.
- The desk of 20 CVs we already built becomes the **floor**, fading at the edges. A thin perspective grid runs behind.

**The 3D moment (three.js)**
1. The page opens: headline words rise one by one.
2. The orange CV lifts off the desk and leans through the headline. It is drawn as **orange lines with an almost clear fill**, so every letter stays readable.
3. The orange dot lands at the end of the headline.
4. Move the mouse: the sheet turns a little (up to 8 degrees), nearby CVs on the desk rise.
5. Move fast or click: a burst of small orange paper pieces flies out and falls back to the desk. At most 120 pieces, drawn in one go.
6. Pick a role in the search: the leaning sheet drops back and **the CV for that role** comes up, with the role name on it.
7. Scroll: the sheet and desk drift up slightly slower than the text.

**Small touches:** hand-drawn arrow "Pick a role" that draws itself once; black pill button.
**Layers:** headline, then the 3D canvas, then the sentence and search on top, so the form is always clickable.
**Speed:** one 3D canvas for the whole page. Current 3D file is 250 KB compressed, limit 270 KB. Loads after the text. Draws nothing when idle.
**Fallback:** phones, weak graphics, data saver and reduced motion get a still drawing of the same picture.
**Files:** `RoleSearchHero.jsx`, `heroDesk.js`, `HeroCanvas.jsx`, `HeroSheets.jsx`, `HeroVisual.jsx`, new `PaperBurst.jsx`, `HandArrow.jsx`.
**Done when:** about 60 frames per second on this PC, letters readable with the sheet in front, role picking still correct, all fallbacks tested.

---

### 2. Role strip (new, slim)

**BugButton:** one line of tool names sliding sideways, edges fading out.
**Ours:** left text "34 roles you can practise for", right side the real role names from `rolesData.js` sliding slowly. Clicking a name opens the role popup we already have.
**Motion:** 40 to 50 seconds per loop, stops on hover or focus, has a pause button.
**Reduced motion:** one still row you can scroll.
**Files:** new `RoleStrip.jsx`, shared `DriftStrip.jsx` (used again in section 7).

---

### 3. Roles ("Every role has its own interview")

**Your comment:** "image is too generic". Your screenshot shows the **old** cards with emoji art. Those are already gone, but the new cards are only text, so they still need real pictures.

**Ours:** each of the 12 cards gets a grey panel with a small drawing of **the work that role is asked about**. No stock photos, no emoji, no AI images.

| Role | Work sample on the card |
|---|---|
| Frontend Developer | A component with spacing guides, one unlabelled button marked |
| Backend Developer | A request and response with timing bars |
| Data Scientist | Scatter plot with a fitted line |
| Machine Learning Engineer | Confusion matrix |
| DevOps Engineer | Build pipeline with one failed stage |
| Site Reliability Engineer | Latency line crossing its limit |
| Product Designer | Three screens joined as a flow |
| UI/UX Designer | One button in all its states |
| Product Manager | Impact against effort grid |
| Engineering Manager | A team's week on a board |
| Technical Writer | A page with edit marks |
| Game Developer | Tile map with a jump path |

**Card (about 380 × 480):** pill with the field, picture panel, role name at 24px, its real sample question, round plus button.
**Motion:** cards rise one after another. On hover the drawing **does one small thing** (the line draws, the failed stage retries, the jump plays). Drag, arrows and keyboard stay as built.
**Popup:** the same drawing appears larger at the top, moving smoothly from the card.
**Files:** `RoleCarousel.jsx`, `RolePopup.jsx`, new folder `landing/worksamples/` (12 small SVG files, loaded near the section).
**Clean-up:** remove the last emoji code (`ROLE_EMOJIS`, `RoleArt.jsx`) once section 10 no longer uses it.

---

### 4. Both sides (the stacking cards)

**Your comment:** "generic cards". Today: three equal white boxes with an icon tile, a number and tags. Any product could use them.

**Ours:** three **full-width** cards that stack like sheets of paper as you scroll.

```
 (o Platform)
 One platform,                          [ For companies | For candidates ]
 both sides.

 +--------------------------------------------------------------+
 | (o CV analysis)                 +--------------------------+ |
 | AI reads every CV               |  ranked list, live       | |
 | Skills, projects and ...        |  scan line, scores fill  | |
 | Skills  Projects  Experience    +--------------------------+ |
 +--------------------------------------------------------------+
   +----------------------------------------------------------+   <- next card slides over
```

**How the stack works**
- Each card is about 1300 × 540. Left 40% words, right 60% grey panel.
- Card 1 stops 96px from the top. Card 2 slides over it, stopping 16px lower, so the edge of card 1 stays visible. Then card 3.
- The covered card shrinks to 95% and fades a little.
- Built with normal sticky positioning, so the scroll is never taken over.

**What is inside each panel** (built from our real screens, marked "Sample data")

| Side | Card (titles unchanged) | Panel | What moves |
|---|---|---|---|
| Company | AI reads every CV | Ranked applicants: rank, name, CV match, stage | Scan line passes, scores fill, rows re-order once |
| Company | AI runs the first rounds | Live interview: timer, voice wave, question and answer | Wave moves, words appear |
| Company | One report per candidate | CV, screening, technical and overall score, then Advance / Hold / Not recommended | Bars fill, overall score adds up |
| Candidate | Practise with an AI interviewer | The practice room from your side of the call | Question types out, mic wave answers |
| Candidate | A scored report | Dial to 77 and four skill bars (same sample as section 5) | Dial turns |
| Candidate | Talent communities | Invitation, join request, a posted opportunity | Invite accepted, post appears |

- The overall score uses our real default weights: **CV 30, screening 30, technical 40**. The sum on the card must be correct.
- Buttons: "Create a company account" and "Practise free", black pill.
- Tabs: full keyboard support (arrow keys), which is missing today. Changing the tab keeps your place on the page.

**Phone:** cards in a normal list, panel above the words.
**Files:** `PlatformTabs.jsx` (rewritten), new `StackedCards.jsx`, new folder `landing/panels/` (6 panels), `ProductPanel.jsx`.
**Done when:** works at 1024, 1280, 1920; tab keys tested; no card taller than the screen minus the header.

---

### 5. Report ("what a candidate gets")

**Problem now:** very long lock (3.6 screens), gradient bars, and on short screens the report shrinks until it is hard to read.

**Ours:** left, the heading and the same 5 steps with the numbered bar; right, one paper report on the grey panel. The report itself does not change size on the page. A "camera" moves **inside** it: step by step it zooms into the part being explained, like the zoom in BugButton's film.

**Data (unchanged, calculated by our own code):** overall 77 "Strong"; communication 82, structure 74, confidence 79, technical 71; 4 of 6 answers with full structure; 3 of 6 with numbers.
**Motion:** dial counts to 77; bars draw as flat lines; the sentence being explained gets an orange marker underline.
**Length:** cut from 3.6 to 3 screens.
**Link:** "See this in your own interview" to sign up.
**Phone:** five short blocks, each with its own cropped part of the report.
**Files:** `ReportAnatomy.jsx` (keep the data part, new view), shared `PinnedSteps.jsx`.

---

### 6. The IntelliHire film (new)

**BugButton:** a full-width film that shrinks while you scroll until it is a small tile beside the giant words "Paste the fix."

**Ours:** the film from your Part 2 plan, "One candidate, end to end", drawn in code. No video file. For comparison, their film is a 4.8 MB download.

**Film, 14 seconds**

| Seconds | Scene | On-screen words |
|---|---|---|
| 0 to 2 | Job post writes itself | Post the role |
| 2 to 4 | CVs fan out like cards | CVs arrive |
| 4 to 6 | Orange scan line, scores fill | Every CV is read |
| 6 to 7.5 | Three CVs slide forward | Shortlist |
| 7.5 to 10 | Two voice waves talk in turn | AI runs the interview |
| 10 to 12 | Dial turns to 77, skills tick | One report |
| 12 to 14 | A person's cursor presses "Shortlist" | **You decide** |

Bold flat scenes: orange, ink, cream and one warm grey, big words on the left, product on the right.

**Scroll:** film about 1300px wide, plays. Scrolling shrinks it to a small tile that parks at the top right of the giant headline:

> **Every score
> shows why.**

at up to 200px, orange end dot, with one sentence and the link "See how it works".

**Controls:** pause button. Stops off screen. Reduced motion shows the final scene still.
**Phone:** film at full width, no shrinking, headline below.
**Files:** new folder `landing/film/` as in your plan (`IntelliHireFilm`, `Stage`, `JobPost`, `CvStack`, `ScanLine`, `ScoreBars`, `Waveforms`, `ReportGauge`, `DecideCursor`, `useFilmTimeline`), new `FilmSection.jsx`.

---

### 7. Numbers (new, slim)

**Rebuilt on 28 December 2026.** The first version set every number in one long sentence: too much text in one place, and half of it was said again in the sections around it (34 roles, 6 fields, 3 stages).

**Now:** one fact, shown. A whole sample screening call as sound, one bar to a second, the interviewer above the line and the candidate below. It plays 20 times faster, waits while it is off screen, and can be paused or dragged. Each answer is written under its topic once it is given. Three limits stay as short lines under it.

| What it says | Where it comes from |
|---|---|
| 3 minutes | `live_seconds` of a screening call (a technical interview runs up to 7, so the text only speaks of the first interview) |
| The seven topics and their order | `_screening_round` in Module 7 `live/prompts.py` |
| 7 days to take the call | `INTERVIEW_LINK_VALID_DAYS` |
| 5 practice interviews a day | `MOCK_SESSIONS_PER_DAY` |
| 50 free CV analyses a month | default Free plan |

**Files:** `CallSection.jsx`, `call/script.js`, `call/call.css`.

---

### 8. How it works (the locked diagram)

**Problem now:** a normal vertical list with icon boxes and glowing dots.

**Ours:** the section locks. A white circle with the IntelliHire mark stays in the centre, and the things around it change for each step. Heading and text on the left change too. On the right, a 01 to 06 bar fills up.

| Step | Who | Around the circle |
|---|---|---|
| 01 Create the role | You | Title, skills, experience, extra fields join in |
| 02 Share the application link | You | One link goes out to LinkedIn, a university group, a community; applications come back |
| 03 AI analyses every CV | AI | CVs on the left; ranked list on the right. Shows default weights: skills 50, experience 25, education 15, meaning match 10 |
| 04 AI screening interview | AI | Two voice waves; communication, motivation, role fit |
| 05 AI technical interview | AI | A line from the CV becomes the question asked |
| 06 Your team decides | You | CV 30 + screening 30 + technical 40 meet; a person chooses; the AI circle goes quiet |

- The pill by the heading flips between **You** and **AI**. In step 06 the person is in front. That is our product's main promise.
- Small dots travel along the lines to show direction.
- Soft orange light behind the right side (BugButton has the same in green), very light.
- Length: 0.6 of a screen per step.
- The bar on the right is made of real buttons: click 04 to jump there.

**Phone / short screens / reduced motion:** a simple numbered list, each step with its finished picture.
**Files:** `PipelineSection.jsx` (rewritten), `PinnedSteps.jsx`, new folder `landing/pipeline/` (6 scenes).
**Done when:** scroll up and down gives the same picture; keyboard can reach all six steps.

---

### 9. Principles ("AI assists. People decide.")

**Problem now:** black box, dot pattern, orange glow, four icon cards. The most common AI-site look.

**Ours**
- The statement in the centre at about 100px on a light grey band with a faint line pattern. Words start pale and turn black one by one as you scroll; "People decide." gets the orange dot.
- Below, the same four principles in a 2 × 2 grid split by thin lines. No boxes, no icons. Title 24px, one sentence.
- Each has one tiny drawn mark: an override switch, two equal scales, an open score, a clock set by the candidate.

**Files:** `PrinciplesBand.jsx` (rewritten), new `ScrubStatement.jsx`.

---

### 10. Coverage ("6 disciplines. 34 roles.") with the CV tray

**Problem now:** six equal boxes with gradient icons, hover covers with emoji.

**Ours:** the **CV tray** line figure you chose, now with a real job:
- One tray with **34 cards**, one per role, and 6 dividers, one per field. The drawing is the data: 7, 7, 5, 5, 5, 5.
- Move the mouse along the tray: cards tip open like a filing drawer and the card you are on rises. Its role name shows beside the tray.
- Beside it, a list of the 6 fields with their counts. Hover a field and its cards rise together. Click a field to see its roles; click a role to open the popup.
- The heading numbers count up once.

**Made with:** the Hairline skill (its fixed engine, our own figure file), black lines, orange only for the chosen card.
**Keyboard and screen readers:** the list does everything the tray does.
**Phone:** list first, tray above it as a still drawing, tap a field to lift its cards.
**Files:** `DisciplinesWall.jsx` (rewritten), new `figures/cvTray.js`, `CvTray.jsx`.

---

### 11. FAQ

**Problem now:** boxed cards; text rather small.
**Ours:** BugButton's layout. Left: heading that stays in place, one line, "Still have questions? Start free". Right: the same 6 questions at 28 to 32px, thin lines between, round plus button that turns into a minus.
**Motion:** answer opens with a height-free reveal and fade, 0.35s. One open at a time, first one open.
**Accessibility:** real buttons linked to their answers, works with find-in-page.
**Files:** `FaqSection.jsx`.

---

### 12. Final call

**Problem now:** orange box, white text that is hard to read, and a robot picture from the login page.
**Ours:** full-width **black band**. Left: "Your next great hire is one interview away" at 72px, white, orange dot, one sentence. Right: white pill "Start hiring", outline pill "Practise free".
**Moment:** the thin lines of one CV sheet draw themselves across the band and stop just behind the buttons. Same sheet as the hero, so the page ends where it began.
**Change from your Part 2 plan:** that said orange with dark text. Black reads better and leads into the light footer.
**Files:** `FinalCta.jsx`. The robot picture stays only on the login page.

---

### 13. Footer

**Problem now (your circle):** the giant "IntelliHire" is cut off at the bottom, almost invisible, and tells the visitor nothing. Also "For candidates" and "For companies" go to the same place.

```
 logo            Product          Get started           Learn
                 Candidates       Practice interviews   Roles covered
                 Companies        Hire with IntelliHire FAQ
                 How it works     Log in
                 Sample report
 (c) 2026 IntelliHire
 ~~~~~~~~~~~~~~  orange voice hills, printed dots  ~~~~~~~~~~~~~~~~
```

**Ours**
- White footer, clear columns, dark readable links with the underline that draws on hover.
- Across the bottom a wide picture, about 430px tall: rows of hills made of tiny printed dots in our oranges. **The shape of the hills is a voice recording**, because our product listens to people speak. Theirs is a landscape; ours is a conversation.
- It moves very slowly, and the hill under the mouse rises.
- The giant cut-off word is removed. The logo at the top does that job.
- "Candidates" opens the candidate tab in section 4, "Companies" the company tab.

**Made with:** plain 2D canvas, about 12 frames a second, only while visible, pause button. Reduced motion: one still picture. Phone: 220px tall.
**Good to know:** the site has no Privacy or Terms page, so the footer will not show links to them. You should have both before launch.
**Files:** `PublicFooter.jsx`, new `VoiceHills.jsx`.

---

## 5. Smooth scrolling

BugButton feels smooth mostly because of **Lenis**. I recommend adding it, on the landing page only:
- 7 KB compressed, MIT licence (free).
- Off for touch screens and reduced motion.
- Menu links, popup and "jump to step" are connected to it so they keep working.

GSAP is not needed: Motion, already in the project, does the same scroll work.

**Mouse follower:** BugButton has a small round dot following the mouse. I put it last, desktop only. The normal cursor always stays.

---

## 6. Shared parts (built once)

`SplitHeading` (upgrade: word turn + end dot), `SectionPill`, `EndDot`, `PillButton`, `ProductPanel`, `StackedCards`, `PinnedSteps`, `DriftStrip`, `PauseButton`, `ScrubStatement`, `SmoothScroll`, `CursorDot`.

Today all lower sections load as one block, which can make the page jump. Each section will load separately with its real height reserved.

---

## 7. Speed limits

| Item | Limit |
|---|---|
| 3D file | 270 KB compressed, desktop only, after the text |
| New code for all other sections | 90 KB compressed, loaded as you scroll |
| New packages | Lenis only |
| Page jump while loading | none |
| Idle page | nothing drawing |
| Total length | about 18 screens (BugButton is 16) |

---

## 8. Build order

You review after each stage. Nothing is committed until you say so.

| Stage | What | Size |
|---|---|---|
| 1 | Shared parts, smooth scroll, separate loading, header | Medium |
| 2 | Hero: centred headline, CV through the words, paper burst, role strip | Large |
| 3 | Role cards: 12 work samples | Medium |
| 4 | Both sides: stacking cards with 6 product panels | Large |
| 5 | Report camera | Medium |
| 6 | Film, giant headline, numbers | Large |
| 7 | How it works, 6 locked scenes | Large |
| 8 | Principles, Coverage with CV tray, FAQ | Medium |
| 9 | Final call, footer with voice hills | Medium |
| 10 | Final checks | Medium |

**Final checks:** widths 320, 375, 768, 1024, 1280, 1440, 1920; short laptop screens; keyboard only; reduced motion; contrast; full test run; lint; production build; 21st check; speed on this PC.

---

## 9. Choices I made for you (tell me if you disagree)

1. **Hero becomes centred.** This changes the side-by-side hero you have now. The CV desk is kept as the floor.
2. **Main buttons become black.** Orange becomes the accent.
3. **Lenis is added** for smooth scrolling.
4. **Final band is black and the footer is light**, replacing "orange band, dark footer with giant word" from your Part 2 plan.
5. **Demo video is left out** until you record IntelliHire.
6. **No pricing section.** BugButton has one, and we do have real plans in the code (Free $0, Pro $29, Business $99), but prices should be shown only when you are ready to charge.
7. **No customer quotes**, because we have no real ones.

---

## 10. Stage 11: the 30-second product film

**Why it replaces the old film:** section 6 had a 17-second loop drawn in code. A real film tells the same story better, and two films on one page would compete. The loop goes, its idea stays.

**Direction**

- **Product.** Companies post a role; IntelliHire reads every CV, runs the first interviews and writes one report; a person decides. Candidates practise first.
- **Character.** Exact, calm, a little warm.
- **World.** Paper: CVs on a desk, the same desk as the hero.
- **Signature.** **One orange dot, never off screen.** It is the dot of our logo. It types the role, presses Publish, reads the CVs, rings the score, speaks in the interview, fills "Selected", and lands back on the logo.
- **Rule.** One idea on screen at a time, big enough to read on a phone. Only facts the product really has. Sample people say "Sample data". No sound, so it can play by itself.

**The 30 seconds**

| Seconds | On screen | Words | The dot is |
|---|---|---|---|
| 0.0 to 3.8 | A role types itself, skills appear, Publish is pressed | New role | the typing cursor, then the press |
| 3.8 to 7.8 | The desk of CVs fills up, a line passes over it | Every CV is read | the reading line |
| 7.8 to 12.2 | One CV rises, its score counts to 90, half rules, half AI | Every score shows why | the ring around 90 |
| 12.2 to 14.6 | Five applicants change places into order | A ranked shortlist | the marker on first place |
| 14.6 to 19.4 | Black room: question, answer, voice | AI runs the first rounds | the voice |
| 19.4 to 22.4 | 90, 80 and 85 join into 85 | One report | the dial |
| 22.4 to 25.0 | Rejected, On hold, Selected | You decide | the fill of "Selected" |
| 25.0 to 27.6 | Orange room: the drawer with 34 role cards | 34 roles to practise | the room itself |
| 27.6 to 30.0 | Logo | Interviews that find real talent | the logo's own dot, where the film began |

**Two cuts:** 16:9 for desktop and tablet, 4:5 for phones, each laid out for its shape, so words stay readable.

**How it is made:** one page in `frontend/film/`, using our own colours, font, logo, role list, sample report and the CV drawer. Every frame is a function of the time, so a script can photograph it frame by frame and turn it into a video. Change a word, run the script, get a new film. None of it ships to visitors; only the video files do.

**The section:** second on the page, straight after the hero, where a visitor asks "what does it do?". The film starts large, plays when seen, and shrinks into the corner of a giant headline while scrolling (the movement we already have):

> **One role,
> filled.**

Controls: pause, progress, full screen. Phones: film, then headline.

**Delivery limits:** nothing downloads until the section is close; poster first; under 3 MB on desktop and 2 MB on phones; no page jump; stops off screen; reduced motion and data saver get the poster and a Play button.

**Skills used:** Unslop for the direction above; Hallmark for one idea per screen and no invented numbers; Hairline for the CV drawer; 21st for references and the final check; Astryx only as a reference, because it needs its own styling system and would be a second one.
