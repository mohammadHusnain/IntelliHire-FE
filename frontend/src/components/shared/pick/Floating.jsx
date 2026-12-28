import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

const GAP = 6, EDGE = 8;

/**
 * A pop-up beside the control that opened it (`anchor`, its element): over everything, on the side with more room, and
 * it stays there while the page scrolls. A press anywhere else closes it. In a dialog it is drawn inside the dialog, so
 * the keyboard and a screen reader stay in there too.
 */
export default function Floating({ anchor, onClose, width = 0, height = 340, end = false, className = "", children, ...rest }) {
  const box = useRef(null);
  const close = useRef(onClose);
  useLayoutEffect(() => { close.current = onClose; });

  useLayoutEffect(() => {
    const el = box.current;
    const put = () => {
      const at = anchor.getBoundingClientRect();
      const page = document.documentElement;
      const seen = window.visualViewport?.height ?? window.innerHeight; // without a phone's keyboard
      if (!anchor.isConnected || at.bottom < 0 || at.top > seen) return close.current();
      el.style.minWidth = `${Math.min(Math.max(at.width, width), page.clientWidth - 2 * EDGE)}px`;
      el.style.maxWidth = `${Math.min(Math.max(at.width, width, 340), page.clientWidth - 2 * EDGE)}px`;
      el.style.maxHeight = `${height}px`;
      const below = seen - at.bottom - GAP - EDGE;
      const above = at.top - GAP - EDGE;
      const up = el.offsetHeight > below && above > below;
      el.style.maxHeight = `${Math.max(120, Math.min(height, up ? above : below))}px`;
      el.style.top = up ? "auto" : `${at.bottom + GAP}px`;
      el.style.bottom = up ? `${page.clientHeight - at.top + GAP}px` : "auto";
      const past = at.left + el.offsetWidth > page.clientWidth - EDGE; // no room to the right: end where the control ends
      const left = end || past ? at.right - el.offsetWidth : at.left;
      el.style.left = `${Math.max(EDGE, Math.min(left, page.clientWidth - EDGE - el.offsetWidth))}px`;
      el.dataset.up = up;
    };
    const moved = (e) => { if (!el.contains(e.target)) put(); };
    const pressed = (e) => { if (!el.contains(e.target) && !anchor.contains(e.target)) close.current(); };
    put();
    window.addEventListener("scroll", moved, true);
    window.addEventListener("resize", put);
    document.addEventListener("pointerdown", pressed);
    return () => {
      window.removeEventListener("scroll", moved, true);
      window.removeEventListener("resize", put);
      document.removeEventListener("pointerdown", pressed);
    };
  }, [anchor, width, height, end]);

  return createPortal(<div ref={box} className={`pick-pop ${className}`} {...rest}>{children}</div>, anchor.closest("[aria-modal=true]") || document.body);
}
