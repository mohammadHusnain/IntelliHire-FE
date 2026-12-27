import { useEffect, useRef } from "react";
import mountStairs from "./figures/stairs";

/**
 * The six steps as a staircase. A picture of the list beside it: the list says everything it shows.
 * `run`: the stairs are built from the floor each time it changes (0: not yet seen), one block each `beat` ms.
 * `shown` is the step pointed at in the list. `onOver` tells which one is pointed at here.
 */
export default function Stairs({ run, beat, shown, onOver, className = "" }) {
  const stage = useRef(null);
  const svg = useRef(null);
  const stairs = useRef(null);
  const tell = useRef(onOver);
  const pointed = useRef(false);

  useEffect(() => { tell.current = onOver; });
  useEffect(() => {
    stairs.current = mountStairs({ stage: stage.current, svg: svg.current }, { onOver: (n) => tell.current(n) });
    return () => stairs.current.destroy();
  }, []);
  useEffect(() => { if (run) stairs.current.climb(beat); }, [run, beat]);
  useEffect(() => {
    if (shown === null && !pointed.current) return;
    pointed.current = shown !== null;
    stairs.current.show(shown);
  }, [shown]);

  return (
    <div ref={stage} aria-hidden="true" className={`lp-tray stairs ${className}`}>
      <svg ref={svg} viewBox="0 0 400 320" />
    </div>
  );
}
