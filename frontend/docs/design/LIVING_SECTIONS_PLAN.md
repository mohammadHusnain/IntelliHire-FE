# Living sections: numbers that count, scroll that moves things, one idea each

Status: planned, then built in the same pass. Branch `IntelliHire-frontend`, `components/landing` only. Follows `SECTIONS_PLAN.md`, which set the layouts.

## What is missing today (seen at 1850 x 917 and 1440 x 900)

1. **Every number is simply there.** 77, 90%, 4 of 6, 34: nothing counts.
2. **Facts.** The strip slides on its own and cuts its own figures at both ends ("4 roles covered").
3. **Six steps.** The black tile is half empty.
4. **Principle.** The logo stands there and does nothing.
5. **Platform cards.** 160 px of nothing between the text and the list.
6. **Scrolling.** 60 frames a second in most places, but single stops of 50 to 133 ms at Roles, Report and Six steps.

## Rules for all motion here

- **Numbers.** One part, `motion/Count.jsx`. The browser counts in CSS (`@property`), React does nothing per frame. The real number is always in the text, so readers, search engines and copy and paste get it, and nothing moves sideways while it counts.
- **Scroll.** CSS scroll timelines only: the browser moves things itself, no script listens to scrolling, nothing is pinned. A browser without them shows the finished picture.
- **Cheap.** Things are moved, not redrawn: transform and opacity, which the graphics card does. Only the digits themselves are redrawn while they count.
- **Rest.** Everything is complete when it stands still, and with reduced motion it starts that way.
- One orange thing moves at a time.

## The sections

| Section | One idea | On scroll | When seen | When touched |
| --- | --- | --- | --- | --- |
| **Report** | A gauge: number, marker, level and ruler go to one value in the same time | The black tile grows into place, the photograph drifts in its frame | The value runs 0 to 77. The ticks behind the marker light up, the level rolls Needs practice, Developing, Strong as each border is passed | Pick another score and all of it runs there from where it is |
| **Findings** | A document being checked | The line under each row is drawn | Blocks fill one by one, "4 of 6" and "82/100" count | |
| **Facts** | One sentence instead of a row of figures | It lights up a few words at a time | Each figure counts from 0, its orange line is drawn with it | |
| **Six steps** | "In six steps", literally: a staircase of six blocks in the Hairline style, in the black tile | On a phone the line fills as you go down | The logo's dot climbs one block for each step the line reaches | Point at a step and its block rises. Point at a block and its step answers |
| **Principle** | The dot of the logo is the decision | The two halves of the sentence come together | The dot nods for each piece of work it has done, the scores count | Decide, and the dot leaves the logo, flies over and becomes the full stop. A new one grows |
| **Own time** | Any hour is fine | | | Drag the interview to any time of the day |
| **Platform cards** | The list says something | | Matches and scores count | |

## What each plugin gives

| Plugin | Used for |
| --- | --- |
| 21st | Count-up patterns compared ([Count Up](https://21st.dev/@unlumen/components/count-up), [Animated Number](https://21st.dev/@reuno-ui/components/animated-number)): they redraw React on every frame, so only the idea was taken. [Workable](https://21st.dev/community/sites?site=www.workable.com&section=03-section) and [Maze](https://21st.dev/community/sites?site=maze.co&section=03-section) for a process told by one large picture. `check` on the finished code |
| Hairline | The staircase: `figures/stairs.js`, drawn with its engine and by its ten rules |
| Unslop | The facts as a sentence no other product could use; no empty band; one bright element |
| Hallmark | Only opacity and transform move, one accent, focus, reduced motion, no invented figures |
| Astryx | Not installed: it needs StyleX and its own components. Its naming rule is kept: a control is called by what it does |

## Done when

- Every figure in these sections counts from 0 once, and is right with motion off.
- Scrolling draws at least as many frames as before, with fewer stops; nothing jumps sideways or down.
- Checked at 375, 820, 1440 and 1850 px, with keyboard, and with reduced motion.

## What was measured

Whole page, 1440 x 900, Intel Iris Xe, mouse wheel at 1600 px a second, on a computer busy with other work, so the figures move a little from run to run.

| | Before | After |
| --- | --- | --- |
| Frames drawn a second | 58, 58 | 59, 58 |
| Stops over 40 ms | 11, 8 | 5, 5 |

Two things were found on the way:

- **The first version of this was slower**, not faster: one inherited value ran the whole report tile, so the browser worked out the style of everything in it on each frame. Now each part has its own transform.
- **Roles stopped for 48 ms** on each small update, because all cards were measured in case one was about to open. `layoutDependency` in `RoleCard` limits that to the card that does.
