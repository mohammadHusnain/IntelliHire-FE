import { useMemo } from "react";
import { create } from "zustand";
import { themeOf } from "@/lib/brandTheme";
import { useCompanyRecord } from "@/store/companyStore";

/** Colours being tried out in Settings. They colour the workspace at once and are gone unless they are saved. */
const usePreview = create(() => ({ colors: null }));
export const previewColors = (colors) => usePreview.setState({ colors });

/** The workspace's colours: the ones being tried out, or the company's own. See lib/brandTheme.js. */
export function useCompanyTheme() {
  const preview = usePreview((s) => s.colors);
  const saved = useCompanyRecord()?.profile;
  const { primaryColor, secondaryColor } = preview || saved || {};
  return useMemo(() => themeOf({ primaryColor, secondaryColor }), [primaryColor, secondaryColor]);
}
