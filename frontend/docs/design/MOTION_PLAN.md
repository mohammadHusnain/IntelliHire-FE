# Motion plan: three landing sections, Login and Registration

Status: **built and tested** on 26 December 2026. Not committed or pushed.

## The one idea: the orange dot is liquid

The dot of our name already ends every headline and follows the mouse. In this round it becomes **ink**: it oozes, stretches,
splits, and is swallowed again. Every new effect uses that same dot, so the page feels like one thing and not like a
collection of effects.

- **Ooze:** drops are joined by a real liquid neck that thins and snaps. The neck is calculated as a sharp line shape, not made
  with a blur filter, so it stays crisp and cheap on slow computers.
- **Ease-out:** everything arrives fast and lands softly, on the curve the site already uses.
- **Story first:** a thing only moves if it shows something true about hiring.

## What each of the five plugins gives

| Plugin | Used for |
|---|---|
| **21st** | References: the curved card row (Coverflow Carousel), things flowing through a hub (Relay Hub, Animated Beam), a shape made of dots (Stigg's closing section), the split login. Its checker reviews the code at the end. Ideas only, no code copied. |
| **Hairline** | The line-drawn drawer of CVs on Registration. It gets a "tour": a first lap by itself, so people see that it can be touched. |
| **Hallmark** | The hard rules: only `transform` and `opacity` move, reduced motion is respected, no invented numbers or quotes. Its lint runs at the end. |
| **Unslop** | What to remove: the pink glow behind the six steps goes; one bright thing per screen. |
| **Astryx** | Its habit of naming motion speeds as shared tokens (`--move-fast`, `--move-medium`, `--move-slow`). The project stays on Tailwind. |

## 1. "Every role has its own interview"

Today: a flat row of cards. Nothing happens until you point at one.

1. **The deck is dealt.** The cards arrive as one pile and are dealt out to the right.
2. **One card is live.** Its drawing plays, its question is spoken word by word and small voice bars move. After five seconds
   the next role takes over. The card you point at becomes the live one.
3. **Ink.** Soft orange ink oozes across the picture of the live card, from where the mouse came in, and drains when it leaves.
4. **Depth.** Cards fold away at both ends of the row and lean with the speed of a drag or scroll, like paper.
5. **A liquid slider** under the row: twelve marks, one a role, and a drop that stretches from mark to mark. It works with the
   mouse, a finger and the arrow keys.
6. A pause button. The row also waits while it is pointed at, focused, off screen, or while a card is open.

## 2. "From job post to offer, in six steps"

Today: labels fade in around the logo, and dots slide along lines over a pink glow.

1. **Everything oozes out of the centre.** At each step the old labels are pulled back in, and the new ones leave the disc as
   drops: a neck stretches, snaps, and the drop opens into its label.
2. **The centre swallows.** An orange drop runs from a label to the disc; the skin of the disc reaches out, closes over it, and a
   ring runs outwards. On lines that lead away, the disc lets the drop go.
3. **Who is at work is visible.** On the three AI steps, voice bars stand around the disc. On your steps it is calm.
4. **Numbers count up** (match, scores), and the step title rises word by word.
5. **Depth with the mouse:** labels move a little, the lines stay attached.
6. The pink glow is replaced by thin rings. The step numbers get the liquid drop.
7. On a phone the same pictures play one after another, in the same style.

## 3. "Your next great hire is one interview away"

Today: a line drawing of a CV that is drawn once.

1. **About 2,400 points of light tell the sentence:** a CV, then a voice (the interview), then a tick (the hire).
2. Between two pictures all points are **pulled into the orange dot**, which swells, and then **ooze out** as the next picture.
3. The mouse parts the points like sand. Pointing at **Start hiring** shows the hire; at **Practise free** the interview.
4. The dark section **rises like liquid**: a dome that flattens as you scroll into it.
5. Ink fills the buttons from the side the mouse came in.
6. Now on phones and tablets too, with fewer points. A pause button. With reduced motion: the finished picture, still.

## 4. Login and Registration

Yes, there is room for more, as long as typing never has to wait for it.

- **Login, right side:** the three promises at the bottom become a small story that plays by itself: a live interview, the report,
  the human decision. A line above each promise fills while its scene plays. Click a promise to see it.
- **Registration, right side:** a **card that fills in while you type**: your name, then the role and skills, then the links and the
  CV, then a stamp. For a company: its own first job page. The drawer of roles stays on the step where the role is chosen.
- **The drop shows where you are:** it runs beside the form to the field you are in.
- **Steps, tabs and buttons:** the step bar fills like ink, the Log in / Create account switch slides, waiting shows two drops that
  merge.
- Headline words rise, fields follow each other in quickly.
- Nothing changes in the APIs, the rules, the routes or what is sent.

## Rules for all of it

- Works with the keyboard; anything that moves by itself for more than five seconds can be paused.
- Stops when off screen or in a hidden tab. No sideways scroll and no jumping layout at 320 to 1920 px.
- Tests for the neck shape, the live card, the slider, the story and the filling card; then the full test run, lint and build.
- Same files in both project folders. No commit, no push.
