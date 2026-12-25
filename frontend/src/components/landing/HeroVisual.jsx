import { Component, lazy, Suspense, useCallback, useEffect, useState } from "react";
import HeroSheets from "./HeroSheets";
import useReducedMotion from "@/hooks/useReducedMotion";

const HeroCanvas = lazy(() => import("./HeroCanvas"));

const ROOMY = "(min-width: 1024px) and (hover: hover) and (pointer: fine)";

function canDraw3D() {
  if (navigator.connection?.saveData || !window.matchMedia?.(ROOMY).matches) return false;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

/** If the 3D scene fails to load or draw, the still picture simply stays. */
class KeepStill extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * The still picture at once, replaced in place by the 3D one when the page is idle and the device suits it.
 * It lies between the headline and the words below it; on a phone it stands under them.
 */
export default function HeroVisual({ picked, role }) {
  const reduced = useReducedMotion();
  const [allowed, setAllowed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (reduced) return;
    const start = () => {
      const can = canDraw3D();
      setAllowed(can);
      if (!can) setReady(false);
    };
    const screen = window.matchMedia?.(ROOMY);
    screen?.addEventListener("change", start);
    const idle = window.requestIdleCallback;
    const id = idle ? idle(start, { timeout: 2500 }) : setTimeout(start, 600);
    return () => {
      screen?.removeEventListener("change", start);
      if (idle) window.cancelIdleCallback(id);
      else clearTimeout(id);
    };
  }, [reduced]);

  const stop = useCallback(() => {
    setAllowed(false);
    setReady(false);
  }, []);
  const show = useCallback(() => setReady(true), []);
  const live = allowed && !reduced;

  return (
    <div aria-hidden className="lp-hero-art" data-visual={live && ready ? "3d" : "still"}>
      <div className="lp-hero-stage">
        <HeroSheets picked={picked} role={role} className={`block h-auto w-full ${live && ready ? "opacity-0 transition-opacity delay-300 duration-0" : ""}`} />
        {live && (
          <KeepStill onFail={stop}>
            <Suspense fallback={null}>
              <div className={`absolute inset-0 transition-opacity duration-300 ${ready ? "opacity-100" : "opacity-0"}`}>
                <HeroCanvas picked={picked} role={role} onReady={show} onLost={stop} />
              </div>
            </Suspense>
          </KeepStill>
        )}
      </div>
    </div>
  );
}
