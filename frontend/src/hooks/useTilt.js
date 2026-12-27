import { useEffect } from "react";
import { clamp, prefersStill, spring, ticker } from "@/lib/liquid";

/** Leans an element a few degrees towards the mouse while it moves over the `aside` around it. */
export default function useTilt(ref, most = 5) {
  useEffect(() => {
    const el = ref.current;
    const stage = el.closest("aside") ?? el;
    if (prefersStill()) return;
    const [x, y] = [spring(0, 90, 14), spring(0, 90, 14)];
    const wake = ticker((dt) => {
      const moving = [x, y].map((s) => s.step(dt)).some(Boolean);
      el.style.transform = x.value || y.value ? `perspective(900px) rotateX(${y.value}deg) rotateY(${x.value}deg)` : "";
      return moving;
    });
    const aim = (toX, toY) => { x.to = toX; y.to = toY; wake(); };
    const onMove = (e) => {
      if (e.pointerType !== "mouse") return;
      const box = stage.getBoundingClientRect();
      aim(clamp((e.clientX - box.left) / box.width * 2 - 1, -1, 1) * most, clamp((e.clientY - box.top) / box.height * 2 - 1, -1, 1) * -most);
    };
    const onLeave = () => aim(0, 0);
    stage.addEventListener("pointermove", onMove, { passive: true });
    stage.addEventListener("pointerleave", onLeave);
    return () => {
      wake.stop();
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerleave", onLeave);
    };
  }, [ref, most]);
}
