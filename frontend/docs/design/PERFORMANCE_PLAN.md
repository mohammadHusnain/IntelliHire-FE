# No waiting between sections and screens – how it works

**Rule for new code:** a new screen goes into `src/config/pages.js`, a new landing section into `SECTIONS` in `LandingPage.jsx`. Loading ahead then works by itself.

## Screens

| What was slow | What happens now | Where |
| --- | --- | --- |
| A screen's code was fetched after the click | It is fetched when the link is pointed at, touched or focused, and in idle moments for everything the sidebar leads to. Not on a data-saving connection | `components/app/Preloader.jsx`, `lib/idle.js` |
| The old screen stayed until the new one was complete | Sidebar and header stay, the content answers at once; a quiet outline shows only if the code is still on its way | `components/app/AppShell.jsx` |
| Even loaded code blinked for a moment | A loaded screen is drawn directly | `lib/page.js` |
| Every visitor loaded the three workspaces | Gate, frame and screen of a role are files of their own, fetched together right after login | `config/pages.js` |
| The page waited for Google Fonts | They load beside the page; the public pages use the font that is served with the site | `index.html` |

## Landing page

| What was slow | What happens now | Where |
| --- | --- | --- |
| Ten sections were built in one go | One at a time, in idle moments, never while somebody scrolls – unless a section is about to be seen, then it goes first | `lib/turns.js`, `SectionSlot.jsx` |
| The 3D desk was built while the page was | It comes after all sections. Its programs are prepared by the graphics card in the background, and only the needed parts of three.js are included | `HeroVisual.jsx`, `HeroCanvas.jsx` |
| Sizes were asked for in the middle of building | They are read when the browser has laid the page out anyway | `FilmSection.jsx`, `LiquidDrop.jsx` |
| Pictures of role cards outside the screen were laid out | The browser skips them until they come near | `landing.css` (`.lp-role-art`) |

After changing a section's height, update its `heights` in `LandingPage.jsx`: they hold its place, so nothing jumps.
