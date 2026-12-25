import { statusLabel } from "@/lib/applicationMap";
import { Title } from "../parts";
import { linear, out, rise, run } from "../time";

const ANSWERS = ["rejected", "on_hold", "selected"];
const box = ({ decide }, n) => ({ left: decide.pills[n][0], top: decide.y, width: decide.pills[n][1], height: decide.h, fontSize: decide.text });

/** 7. A person decides. */
export function Decide({ t, L }) {
  const { decide } = L;
  const gone = 24.95;
  return (
    <>
      <Title t={t} at={22.5} end={gone} lines={decide.lines} xy={decide.title} size={decide.size} />
      <p className="f-soft f-at" style={{ left: decide.who[0] + 6, top: decide.who[1], ...rise(t, 22.75, gone) }}>Aisha Khan, Frontend Developer</p>
      {ANSWERS.map((status, n) => {
        const near = n === 1 ? run(t, 22.85, 0.2) - run(t, 23.3, 0.2) : 0;
        const pressed = n === 2 ? Math.sin(Math.PI * run(t, 23.65, 0.26, linear)) : 0;
        const other = n < 2 ? 0.55 * run(t, 23.95, 0.4) : 0;
        const { opacity, transform } = rise(t, 22.7 + n * 0.09, gone);
        return <span key={status} className="f-answer" style={{ ...box(L, n), opacity: opacity * (1 - other), background: `rgb(255 255 255 / ${0.55 + 0.45 * out(near)})`, transform: `${transform} scale(${1 - pressed * 0.05})` }}>{statusLabel(status)}</span>;
      })}
    </>
  );
}

/** The chosen word stays readable on top of the dot that fills its button. */
export const Chosen = ({ t, L }) => (
  <span className="f-answer f-chosen" style={{ ...box(L, 2), opacity: run(t, 23.85, 0.2) * (1 - run(t, 24.95, 0.2)) }}>{statusLabel("selected")}</span>
);
