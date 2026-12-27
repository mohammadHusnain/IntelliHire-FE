import { useEffect, useRef } from "react";
import { circle, neck, prefersStill, ticker } from "@/lib/liquid";

/** Something is being worked on: two drops that run into each other and part again. */
export default function LiquidWait() {
  const path = useRef(null);
  useEffect(() => {
    const drops = path.current; // the ref is empty before this effect is undone
    let time = 0;
    const draw = () => {
      const x = Math.cos(time * 3.6) * 8.5;
      const [a, b] = [[14 - x, 9, 4.4], [14 + x, 9, 3.2]];
      drops.setAttribute("d", circle(...a) + circle(...b) + neck(a, b, 3));
    };
    draw();
    if (prefersStill()) return;
    const run = ticker((dt) => {
      time += dt;
      draw();
      return true;
    });
    run();
    return run.stop;
  }, []);
  return <svg viewBox="0 0 28 18" width="28" height="18" aria-hidden="true" className="shrink-0"><path ref={path} fill="currentColor" /></svg>;
}
