import { useEffect, useRef, useState } from "react";
import useInView from "@/hooks/useInView";
import useReducedMotion from "@/hooks/useReducedMotion";
import paintVoiceHills from "./figures/voiceHills";
import PauseButton from "./PauseButton";

const FRAME = 1000 / 12;

/** Hills in the shape of a voice recording. They move slowly, rise under the mouse, and rest when out of sight. */
export default function VoiceHills() {
  const [box, inView] = useInView({ threshold: 0, once: false });
  const canvas = useRef(null);
  const scene = useRef({ time: 0, at: 0, rise: 0, goal: 0 });
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();
  const running = inView && !paused && !reduced;

  useEffect(() => {
    const el = canvas.current;
    const paint = () => paintVoiceHills(el, { width: el.offsetWidth, height: el.offsetHeight, ...scene.current });
    const watch = new ResizeObserver(paint);
    watch.observe(el);
    const timer = running && setInterval(() => {
      const s = scene.current;
      s.time += FRAME / 1000;
      s.rise += (s.goal - s.rise) * 0.18;
      paint();
    }, FRAME);
    return () => {
      watch.disconnect();
      clearInterval(timer);
    };
  }, [running]);

  const onPointerMove = (e) => {
    if (e.pointerType !== "mouse") return;
    Object.assign(scene.current, { at: e.nativeEvent.offsetX, goal: 1 });
  };

  return (
    <div ref={box} className="relative">
      <canvas ref={canvas} aria-hidden="true" onPointerMove={onPointerMove} onPointerLeave={() => (scene.current.goal = 0)} className="block h-[220px] w-full [image-rendering:pixelated] sm:h-[430px]" />
      {!reduced && <PauseButton paused={paused} onToggle={() => setPaused((v) => !v)} what="the picture" className="absolute bottom-4 right-4 bg-white sm:bottom-6 sm:right-8" />}
    </div>
  );
}
