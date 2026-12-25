# Three sections redrawn, the card gap closed, scrolling fixed

Status: planned, then built in the same pass. Branch `IntelliHire-frontend`, frontend only.

## What is wrong today

1. **Principle and six steps look the same.** Both put the logo in a ring in the middle, draw orbits around it and hang small boxes on the edge. Only the text differs.
2. **Report.** The heading sits at the top left, the text at the bottom left, and nothing in between. The numbered bar 01 to 05 says nothing about what it opens. The report itself is cropped and faded.
3. **Platform cards.** The title is pushed to the bottom of a tall card, so a hole opens under the label. The cards behind shrink to 95%, so no edge lines up with the next one.
4. **Scrolling.** Measured with a 4x slowed computer: 11 to 30 frames a second in *every* section, so it is not one bad animation. The cause is constant:
   - a script (Lenis) moves the page itself, so every wheel turn waits for the page's own work;
   - about 200 paused animations each hold a layer in graphics memory, 91 layers in all;
   - two sections are pinned for 300% and 460% of the screen and redraw while scrolling.

## One language, two characters

Shared by all: DM Sans, orange as the one accent, black, paper white, 16 px corners, the label above the heading, the orange full stop, one easing curve.

| | Principle | Six steps |
| --- | --- | --- |
| Idea | A sentence in two halves: machine, people | A relay: work is handed from you to the AI and back |
| Shape | Two large filled tiles side by side | An open map with two lanes and one line, no tiles around the steps |
| Leading element | Type at 96 px, a photograph, the logo at full height | The orange line and its numbered stops |
| Ground | Warm grey, pale orange, photograph | Paper white, one black cell |
| Reader does | Decides: the sentence gets its full stop | Follows the baton, can play it again |

## 1. Principle: "AI assists. People decide."

- **Purpose.** Answer the visitor's first worry: does a machine reject people here? They should feel the answer by pressing a button, not read it.
- **Visual direction.** Left half: the AI. Pale orange, the logo mark standing full height like somebody waiting, next to the work it has done and what it would say. Right half: people. A photograph of a hiring team talking.
- **Layout.** 12 columns, 5 and 7. The sentence runs across both halves on one baseline. Under it, on the left what the product is for, on the right the two buttons. Below, the three other principles in an open ruled row, each with its small working picture.
- **Type, space, colour.** Sentence 52 to 98 px. Inner space 32 px. Black on pale orange, white on a dark foot of the photograph (contrast above 7:1).
- **Image.** Hiring team at a table, right half, cropped so faces stay clear of text.
- **Motion.** The three pieces of work tick in, one after another, once. On a decision, an orange drop flies from the button and becomes the full stop. Nothing else moves.
- **Responsive.** Tablet and phone: the tiles stack, the sentence keeps its order, buttons are full width on a phone, the row becomes a list.
- **Performance.** No canvas, no redrawing SVG, no scroll listener. The former 280 line stage script goes.

## 2. How it works: "From job post to offer, in six steps."

- **Purpose.** Show the order, and above all who does what.
- **Visual direction.** A relay on a map. Top lane: you. Bottom lane: the AI. One line goes along the top, down to the AI, along, and back up to you.
- **Layout.** 4 columns, 2 rows. Top: 1, 2, photograph, 6. Bottom: black cell with the logo, 3, 4, 5. So the line never crosses itself, and the hand-overs are the two vertical pieces.
- **Type, space, colour.** Stops are 44 px circles, black for you and orange for the AI. Titles 24 px, text 16 px, no boxes around the steps.
- **Image.** A candidate with a laptop and headphones, between "share the link" and "decide": the person all this is about.
- **Motion.** A drop runs the line once when the map is seen; each stop fills and its small picture plays when the drop arrives. A button plays it again. At rest nothing runs.
- **Responsive.** Phone and tablet: one line down the left edge, steps under one another, the photograph first, the black cell last.
- **Performance.** Pure CSS transforms with delays, no measuring, no pinned screen. The section shrinks from 460% of the screen to about 140%.

## 3. Report: "Know exactly where you stand."

- **Purpose.** Take the heading literally: show a scale and the place on it.
- **Visual direction.** One black instrument: a very large score and a ruler from 0 to 100 with the product's real levels (Needs practice, Developing, Strong, Interview ready).
- **Layout.** Heading left, text and button right, on one line, so no hole. Then the black tile: number and meaning on the left, photograph on the right, ruler across the full width. Then the report's findings as three wide ruled rows, like a document.
- **Type, space, colour.** Score up to 208 px. White on black, orange only for the marker.
- **Image.** A candidate in a video interview. Dark by nature, so it belongs to the tile.
- **Motion.** Named buttons (Overall, Communication, Answer structure, Confidence, Technical relevance) move the marker along the ruler. They replace 01 to 05. Rows appear once.
- **Responsive.** Phone: photograph on top, then the score, buttons wrap, level names shorten to the active one.
- **Performance.** Marker and ruler are transforms. No camera, no resize watcher, no pinned screen.

## 4. Platform cards

Label, title and text stand together at the top. The points become ruled rows at the bottom. The card gets lower. Cards no longer shrink or fade while scrolling, so all edges line up, and stacking is plain CSS.

## 5. Scrolling

1. Remove Lenis. The browser scrolls the page itself, off the page's own thread. Links still glide to their section.
2. Sections off screen are skipped by the browser (`content-visibility`), with their real size remembered so nothing jumps.
3. Animations that wait to be seen no longer hold a layer.
4. No pinned sections except the film.

## Photographs

| Picture | From | Licence |
| --- | --- | --- |
| Hiring team | nappy.co | CC0 |
| Candidate with headphones | nappy.co | CC0 |
| Video interview | Burst by Shopify | Free for commercial use, no credit needed |

WebP, three or four widths each, `srcset` and `sizes`, fixed proportions, loaded only when near.

## What each skill gives

| Skill | Used for |
| --- | --- |
| 21st | Structure references: [Teamtailor](https://21st.dev/community/sites?site=www.teamtailor.com&section=02-section) (large type over a photograph of people), [LiveKit](https://21st.dev/community/sites?site=livekit.com&section=05-section) (steps on one line), [Fathom](https://21st.dev/community/sites?site=usefathom.com&section=03-section) (figures on a black band), [Workable](https://21st.dev/community/sites?site=www.workable.com&section=10-section) (product piece with a photograph). `check` on the code |
| Unslop | One bright element per section, real things instead of decoration, 4 px grid |
| Hallmark | A different shape for every section, material first (photographs, real figures), focus and reduced motion |
| Hairline | Rules for the line figures: one weight, one bright place, a composed picture at rest |
| Astryx | Not adopted: it needs StyleX and would replace the project's own components. Only its rule of naming controls by what they do |
