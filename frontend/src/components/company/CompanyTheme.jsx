import { useLayoutEffect } from "react";
import { useCompanyTheme } from "@/hooks/useCompanyTheme";

/** Puts the company's colours on <html>, where styles/portal.css has the usual ones, so menus and dialogs get them too. Set before the page is painted. */
export default function CompanyTheme() {
  const { vars, hasSecondary } = useCompanyTheme();
  useLayoutEffect(() => {
    const root = document.documentElement;
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    root.toggleAttribute("data-deep", hasSecondary);
    return () => {
      for (const name of Object.keys(vars)) root.style.removeProperty(name);
      root.removeAttribute("data-deep");
    };
  }, [vars, hasSecondary]);
  return null;
}
