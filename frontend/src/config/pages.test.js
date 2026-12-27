import { describe, expect, it, vi } from "vitest";
import { matchPath } from "react-router-dom";
import { ADMIN, CANDIDATE, CANDIDATE_FOCUS, COMPANY, COMPANY_FOCUS, CandidateGate, CandidateLayout, GUEST, NEXT, PUBLIC, WORKSPACE, preloadPath } from "./pages";
import { ROLES, ROLE_DASHBOARDS } from "./routes";
import { CANDIDATE_NAV } from "@/components/candidate/nav";
import { COMPANY_NAV } from "@/components/company/nav";

const ALL = [...PUBLIC, ...GUEST, ...CANDIDATE_FOCUS, ...CANDIDATE, ...COMPANY_FOCUS, ...COMPANY, ...ADMIN];
const has = (list, path) => list.some(([pattern]) => matchPath(pattern, path));

describe("pages", () => {
  it("lists every address once, and each can be fetched ahead of time", () => {
    const paths = ALL.map(([path]) => path);
    expect(new Set(paths).size).toBe(paths.length);
    ALL.forEach(([, Page]) => expect(Page.preload).toBeTypeOf("function"));
    Object.values(NEXT).flat().forEach((Page) => expect(Page.preload).toBeTypeOf("function"));
  });

  it("has a screen behind every sidebar link and every dashboard", () => {
    CANDIDATE_NAV.flatMap((g) => g.items).forEach(({ to }) => expect(has(CANDIDATE, to)).toBe(true));
    COMPANY_NAV.flatMap((g) => g.items).forEach(({ to }) => expect(has(COMPANY, to)).toBe(true));
    Object.values(ROLE_DASHBOARDS).forEach((path) => expect(has(ALL, path)).toBe(true));
    Object.values(ROLES).filter((role) => ROLE_DASHBOARDS[role]).forEach((role) => expect(WORKSPACE[role].length).toBeGreaterThan(5));
  });

  it("fetches a screen together with the frame around it", async () => {
    const Settings = CANDIDATE.find(([path]) => path === "/candidate/settings")[1];
    const fetched = [CandidateGate, CandidateLayout, Settings].map((Page) => vi.spyOn(Page, "preload").mockResolvedValue());
    await preloadPath("/candidate/settings");
    fetched.forEach((preload) => expect(preload).toHaveBeenCalledTimes(1));
    await expect(preloadPath("/no-such-place")).resolves.toBeUndefined();
  });
});
