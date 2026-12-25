import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { NEXT, WORKSPACE, preloadPath } from "@/config/pages";
import { ROLE_DASHBOARDS } from "@/config/routes";
import { preloadInTurn } from "@/lib/idle";
import { useAuthStore } from "@/store/authStore";

/** Fetches a screen's code when its link is pointed at, focused or touched, and the likely next screens in idle moments. */
export default function Preloader() {
  const role = useAuthStore((s) => s.user?.role);
  const { pathname } = useLocation();

  useEffect(() => {
    const aim = (e) => {
      const link = e.target.closest?.("a[href]");
      if (link && link.origin === window.location.origin && link.pathname !== window.location.pathname) preloadPath(link.pathname);
    };
    const kinds = ["pointerover", "focusin", "touchstart"];
    kinds.forEach((kind) => document.addEventListener(kind, aim, { passive: true }));
    return () => kinds.forEach((kind) => document.removeEventListener(kind, aim));
  }, []);

  // Just signed in: the frame of the workspace and its first screen are fetched together, not one after the other.
  useEffect(() => {
    if (ROLE_DASHBOARDS[role]) preloadPath(ROLE_DASHBOARDS[role]);
  }, [role]);

  useEffect(() => {
    const next = role ? WORKSPACE[role] : NEXT[pathname];
    if (!next) return;
    let undo = () => {};
    // The screen in front of the person comes first.
    const timer = setTimeout(() => { undo = preloadInTurn(next); }, role ? 1200 : 600);
    return () => {
      clearTimeout(timer);
      undo();
    };
  }, [role, role ? "" : pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
