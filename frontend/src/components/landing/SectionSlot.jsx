import { Component, Suspense } from "react";

/** One section failing to download must not take the page down with it. */
class Guard extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Loads one section on its own, holding its place meanwhile. `heights` are its real heights on phone, tablet and desktop. */
export default function SectionSlot({ id, heights: [phone, tablet, desktop], children }) {
  const place = (
    <div id={id} aria-hidden data-section-loading className="lp-slot" style={{ "--phone": phone, "--tablet": tablet, "--desktop": desktop }} />
  );
  return (
    <Guard>
      <Suspense fallback={place}>{children}</Suspense>
    </Guard>
  );
}
