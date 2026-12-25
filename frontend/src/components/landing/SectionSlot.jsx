import { Component, startTransition, useEffect, useRef, useState } from "react";
import { drawn, takeTurn } from "@/lib/turns";

/** One section failing must not take the page down with it. */
class Guard extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Holds a section's place until its turn comes, or until it is about to be seen. `load` fetches the section.
 * `heights` are its real heights on phone, tablet and desktop. `spills`: it paints outside its own box, so it is never skipped while out of sight.
 */
export default function SectionSlot({ id, heights: [phone, tablet, desktop], load, spills = false }) {
  const [Section, setSection] = useState(null);
  const [failed, setFailed] = useState(false);
  const place = useRef(null);
  const placed = useRef(null);
  const [measured, setMeasured] = useState(false);

  useEffect(() => {
    const turn = takeTurn(() =>
      load().then(
        (mod) => new Promise((done) => {
          placed.current = done;
          startTransition(() => setSection(() => mod.default));
        }),
        () => setFailed(true),
      ),
    );
    const near = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((seen) => seen.some((s) => s.isIntersecting) && turn.hurry(), { rootMargin: "100% 0px" });
    if (near) near.observe(place.current);
    else turn.hurry();
    return () => {
      near?.disconnect();
      turn.cancel();
      placed.current?.();
    };
  }, [load]);

  // The next section waits until this one stands.
  useEffect(() => {
    if (!Section) return;
    placed.current?.();
    if (spills) return;
    let gone = false;
    drawn().then(drawn).then(() => gone || setMeasured(true));
    return () => { gone = true; };
  }, [Section, spills]);

  if (failed) return null;
  if (Section) return <Guard><div className="lp-section" data-measured={measured}><Section /></div></Guard>;
  return <div ref={place} id={id} aria-hidden data-section-loading className="lp-slot" style={{ "--phone": phone, "--tablet": tablet, "--desktop": desktop }} />;
}
