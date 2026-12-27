import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { scrollPageTo } from "@/lib/smoothScroll";

const NAV_OFFSET = 88;

/** Sent with a section's id when a link asks for it, so a section with tabs can open the right one. */
export const SECTION_EVENT = "landing:section";

export function scrollToSection(id, behavior = "smooth") {
  window.dispatchEvent(new CustomEvent(SECTION_EVENT, { detail: id }));
  const el = document.getElementById(id);
  if (!el) return false;
  const top = (el.closest("section") ?? el).getBoundingClientRect().top + window.scrollY - NAV_OFFSET;
  scrollPageTo(top, behavior);
  return true;
}

/** Scrolls to a landing-page section, routing to "/" first when elsewhere. */
export default function useSectionNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  return useCallback(
    (id) => {
      if (pathname === "/") {
        scrollToSection(id);
        window.history.replaceState(null, "", `#${id}`);
      } else {
        navigate(`/#${id}`);
      }
    },
    [navigate, pathname],
  );
}
