import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/dm-sans";
import "@/styles/fonts.css";
import "@/components/landing/landing.css";
import "./film.css";
import logo from "@/assets/logo/logo.png";
import Film from "./Film";
import { CUTS } from "./layout";
import { LENGTH } from "./time";

/**
 * The film's studio. `/film/` plays it, with a slider; `/film/?cut=tall` shows the phone cut.
 * `/film/?still` waits for `film.seek(seconds)`, which is how render.mjs photographs every frame.
 */
const query = new URLSearchParams(location.search);
const cut = query.get("cut") === "tall" ? "tall" : "wide";
const STEP = 1 / 60;

// The film has its own clock, so anything that asks the browser for the time moves exactly one frame at a time.
const realFrame = window.requestAnimationFrame.bind(window);
let clock = 0;
let waiting = [];
performance.now = () => clock * 1000;
window.requestAnimationFrame = (call) => waiting.push(call);
window.cancelAnimationFrame = (id) => { waiting[id - 1] = undefined; };

/** Where the typing cursor stands after each letter of the role. */
function carets({ role: { lines, x, y, size } }) {
  const ruler = document.createElement("div");
  ruler.className = "landing-theme film";
  document.body.append(ruler);
  const places = lines.flatMap((line, n) =>
    Array.from({ length: line.length + (n ? 0 : 1) }, (_, i) => {
      ruler.innerHTML = `<p class="f-title" style="font-size:${size}px"></p>`;
      ruler.firstChild.textContent = line.slice(0, i + (n ? 1 : 0)).replace(/ $/, "\u00A0");
      return { x: x + ruler.firstChild.getBoundingClientRect().width + 18, y: y + (n + 0.52) * size * 0.98 };
    }),
  );
  ruler.remove();
  return places;
}

await document.fonts.load('500 100px "DM Sans Variable"');
// Ready before its scene, or the photograph is taken while the browser is still unpacking it.
const picture = new Image();
picture.src = logo;
await picture.decode();
const caret = carets(CUTS[cut]);
const root = createRoot(document.getElementById("film"));

function frame() {
  const due = waiting;
  waiting = [];
  due.forEach((call) => call?.(clock * 1000));
  flushSync(() => root.render(<Film t={clock} cut={cut} caret={caret} />));
}

/** Goes to a moment, passing every frame on the way there. */
function seek(to) {
  if (to < clock) clock = to;
  while (clock < to - 1e-6) {
    clock = Math.min(to, clock + STEP);
    frame();
  }
  frame();
}

window.film = { seek, size: [CUTS[cut].W, CUTS[cut].H], length: LENGTH };
seek(0);

if (!query.has("still")) {
  const stage = document.getElementById("film");
  const bar = document.createElement("div");
  bar.className = "studio";
  bar.innerHTML = `<button type="button">Pause</button><input type="range" min="0" max="${LENGTH}" step="0.01" /><output></output>`;
  document.body.append(bar);
  const [button, slider, label] = bar.children;
  let [playing, last] = [true, 0];
  button.onclick = () => { playing = !playing; button.textContent = playing ? "Pause" : "Play"; };
  slider.oninput = () => { playing = false; button.textContent = "Play"; seek(+slider.value); };
  stage.style.zoom = Math.min(innerWidth / CUTS[cut].W, (innerHeight - 80) / CUTS[cut].H);
  realFrame(function play(now) {
    if (playing) seek((clock + Math.min(0.1, (now - last) / 1000)) % LENGTH);
    last = now;
    slider.value = clock;
    label.textContent = clock.toFixed(2);
    realFrame(play);
  });
}
