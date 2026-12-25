import { useEffect, useRef, useState } from "react";
import { m, useSpring } from "motion/react";
import useMedia from "@/hooks/useMedia";

const FOLLOW = { stiffness: 420, damping: 34, mass: 0.5 };
const PRESSABLE = 'a, button, input, [role="tab"]';

function Dot() {
  const x = useSpring(0, FOLLOW);
  const y = useSpring(0, FOLLOW);
  const seen = useRef(false);
  const [look, setLook] = useState({ opacity: 0, scale: 1 });

  useEffect(() => {
    const onMove = (e) => {
      if (e.pointerType !== "mouse") return;
      // Beside the cursor, so it never covers what is being pointed at.
      const [toX, toY] = [e.clientX + 14, e.clientY + 16];
      if (seen.current) { x.set(toX); y.set(toY); } else { x.jump(toX); y.jump(toY); }
      seen.current = true;
      const scale = e.target.closest?.(PRESSABLE) ? 1.9 : 1;
      setLook((now) => (now.opacity && now.scale === scale ? now : { opacity: 1, scale }));
    };
    const onLeave = () => {
      seen.current = false;
      setLook({ opacity: 0, scale: 1 });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [x, y]);

  return <m.span aria-hidden="true" className="lp-cursor" initial={false} animate={look} transition={{ duration: 0.2 }} style={{ x, y }} />;
}

/** The orange dot of our name, following the mouse. The normal cursor stays. */
export default function CursorDot() {
  return useMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)") ? <Dot /> : null;
}
