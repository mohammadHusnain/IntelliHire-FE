import { useMemo } from "react";
import { makeDot } from "./dot";
import { CUTS } from "./layout";
import Desk from "./scenes/Desk";
import { Chosen, Decide } from "./scenes/Decide";
import Logo from "./scenes/Logo";
import Practise from "./scenes/Practise";
import Report from "./scenes/Report";
import Role from "./scenes/Role";
import Shortlist from "./scenes/Shortlist";
import Talk from "./scenes/Talk";
import { run } from "./time";

/** One picture of the film, at `t` seconds. `caret` holds where the typing cursor stands after each letter. */
export default function Film({ t, cut, caret }) {
  const L = CUTS[cut];
  const dot = useMemo(() => makeDot(L, caret), [L, caret])(t);
  const seen = (Scene, from, to) => t >= from && t < to && <Scene t={t} L={L} />;
  const logo = 1 - run(t, 0.2, 0.5) + run(t, 27.9, 0.4); // the picture of the logo has a slightly deeper orange
  return (
    <div className="landing-theme film" data-cut={cut} style={{ width: L.W, height: L.H }}>
      {seen(Role, 0, 3.9)}
      {seen(Shortlist, 12, 15.4)}
      {seen(Desk, 3.6, 14.9)}
      {seen(Report, 19.5, 25)}
      {seen(Decide, 22.4, 25.8)}
      {seen(Logo, 27.5, 31)}
      {seen(Talk, 14.6, 20.25)}
      <i
        className="f-dot"
        style={{ left: dot.x - dot.w / 2, top: dot.y - dot.h / 2, width: dot.w, height: dot.h, background: `color-mix(in srgb, var(--orange), #E5450C ${logo * 100}%)`, transform: `rotate(${dot.turn}rad) scale(${dot.stretch}, ${dot.squeeze})` }}
      />
      {seen(Chosen, 23.8, 25.2)}
      <Practise t={t} L={L} />
    </div>
  );
}
