import { describe, expect, it } from "vitest";
import { nextStep } from "./nextStep";

const invitation = { applicationId: "app-1", jobTitle: "Frontend Engineer", companyName: "Acme", kind: "technical", expiresAt: "2026-11-20T10:00:00Z" };
const openSession = { id: "s1", role_title: "Backend Engineer", date: "2026-06-01T09:00:00Z" };
const weakest = ["confidence", 5.1];

describe("nextStep", () => {
  it("puts a real interview before everything else", () => {
    const step = nextStep({ invitation, openSession, scored: 3, weakest, missing: 2 });
    expect(step).toMatchObject({ to: "/candidate/applications/app-1", title: "Take your technical interview" });
  });

  it("then an open practice interview, then the weakest area", () => {
    expect(nextStep({ openSession, scored: 3, weakest, missing: 2 }).to).toBe("/candidate/interview/room?s=s1");
    expect(nextStep({ scored: 3, weakest, missing: 2 })).toMatchObject({ title: "Practise confidence", area: 5.1, to: "/candidate/interview/setup" });
  });

  it("starts someone new with the profile, and lets them practise right away too", () => {
    expect(nextStep({ scored: 0, missing: 1 })).toMatchObject({ to: "/candidate/profile", other: { to: "/candidate/interview/setup" } });
    expect(nextStep({ scored: 0, missing: 1 }).text).toContain("One thing is still missing");
    expect(nextStep({ scored: 0, missing: 0 }).to).toBe("/candidate/interview/setup");
  });
});
