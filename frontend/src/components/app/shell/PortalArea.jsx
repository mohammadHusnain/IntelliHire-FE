import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";

const areaOf = (pathname) => /^\/(candidate|company|admin)(?:\/|$)/.exec(pathname)?.[1];

/** Marks <html> with the portal on screen, which switches styles/portal.css on. It sits there, not on a box, because menus and dialogs are drawn at the end of <body>. */
export default function PortalArea() {
  const area = areaOf(useLocation().pathname);
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (area) root.dataset.area = area;
    return () => { delete root.dataset.area; };
  }, [area]);
  return null;
}
