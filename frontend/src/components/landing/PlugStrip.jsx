import { useEffect, useRef } from "react";
import mountPlugStrip from "./figures/plugStrip";

/** The connections as plugs over a strip. A picture of the switches beside it: they do everything it does. */
export default function PlugStrip({ on, last, over, onOver, onPick, className = "" }) {
  const stage = useRef(null);
  const svg = useRef(null);
  const strip = useRef(null);
  const tell = useRef({});
  const count = on.length;

  useEffect(() => { tell.current = { onOver, onPick }; });
  useEffect(() => {
    strip.current = mountPlugStrip({ stage: stage.current, svg: svg.current }, count, { onOver: (n) => tell.current.onOver(n), onPick: (n) => tell.current.onPick(n) });
    return () => strip.current.destroy();
  }, [count]);
  useEffect(() => strip.current.set(on, last), [on, last]);
  useEffect(() => strip.current.point(over), [over]);

  return (
    <div ref={stage} aria-hidden="true" className={`lp-tray ${className}`}>
      <svg ref={svg} viewBox="0 0 400 320" />
    </div>
  );
}
