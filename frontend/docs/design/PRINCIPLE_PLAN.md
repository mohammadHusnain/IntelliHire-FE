# "AI assists. People decide." – plan

**Problem.** A centred headline over four small icons in a 2 × 2 grid. It could belong to any product, and nothing on it shows the principle.

**Idea.** The orange dot of our logo is the full stop of "People decide." Until somebody decides, that full stop is an empty ring. The visitor presses the button, the drop runs down and closes the sentence. The section does not claim the principle, it behaves like it.

## Layout

| Desktop (from 1024) | Tablet and phone |
| --- | --- |
| "AI assists." top left, "People decide" bottom right, the logo between them | "AI assists.", the logo, the four principles, "People decide" |
| Left of the logo what goes in: own time, same questions | A line leads from the logo down behind the cards |
| Right of the logo what comes out: explained score, your decision | Each card plays when it comes into view |

## The logo in the middle

- Drawn as a vector (traced from `logo-mark.png`), so it stays sharp at any size and its dot can move.
- The dot looks at the mouse, and at the card whose turn it is. The marks around it rise towards the mouse, and move while the AI works.
- An orange point travels on the outer ring to the card whose turn it is.

## What happens, once, in about five seconds

1. **Candidate respect** – the interview slides from office hours to Sunday 21:40. A drop runs into the logo.
2. **Consistent evaluation** – three candidates get the same five questions, one after another. A drop runs in.
3. **Explainable scores** – a drop leaves the logo, the score opens into its reasons.
4. **Human in control** – a drop leaves the logo and stops at the card. It waits. Two buttons: "Invite" and "Not yet". Agreeing and overruling both work, and both close the sentence.

Then everything rests. Pointing at a card plays it again.

## What each skill gave

| Skill | Used for |
| --- | --- |
| Unslop | One bright element (the logo), quiet cards, no icon row, one signature detail (the dot) |
| 21st | References: [Miro](https://21st.dev/community/sites?site=miro.com&section=02-section) (lines from real product pieces into the middle), [Linear](https://21st.dev/community/sites?site=linear.app&section=04-section) (a drawing per principle that shows it), [Qodo](https://21st.dev/community/sites?site=www.qodo.ai&section=02-section) (a two-part sentence, machine and people). Structure only. `check` runs on the code |
| Hairline | One line weight, one bright place, springs, a composed picture at rest |
| Hallmark | Left/right composition in place of the centred one, no invented numbers, focus, reduced motion |
| Astryx | Its naming and state rules only; the project keeps its own components |

## Limits

Only `transform`, `opacity` and SVG paths move. Nothing runs while the section is out of view or at rest. Reduced motion: the finished picture at once, the buttons still work. No new package, no backend change.
