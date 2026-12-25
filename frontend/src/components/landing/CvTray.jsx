import { useEffect, useRef } from "react";
import mountCvTray from "./figures/cvTray";

/**
 * The drawer of CVs, one card a role. A picture of the list beside it: the list does everything it does.
 * `shown` is the field, or the one card in it, that stands up. `onOver` and `onPick` get the same shape back.
 */
export default function CvTray({ counts, shown, onOver, onPick, className = "" }) {
  const stage = useRef(null);
  const svg = useRef(null);
  const tray = useRef(null);
  const tell = useRef({});
  const { field, card } = shown;

  useEffect(() => { tell.current = { onOver, onPick }; });
  useEffect(() => {
    tray.current = mountCvTray({ stage: stage.current, svg: svg.current }, counts, { onOver: (slot) => tell.current.onOver(slot), onPick: (slot) => tell.current.onPick(slot) });
    return () => tray.current.destroy();
  }, [counts]);
  useEffect(() => tray.current.show({ field, card }), [counts, field, card]);

  return (
    <div ref={stage} aria-hidden="true" className={`lp-tray ${className}`}>
      <svg ref={svg} viewBox="0 0 400 320" />
    </div>
  );
}
