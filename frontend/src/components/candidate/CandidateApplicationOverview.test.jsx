import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { setTokens } from "@/api/tokenStorage";
import { server } from "@/test/server";
import { json, route } from "@/test/fixtures";
import { trackingApi } from "@/api/trackingApi";
import { useRemote } from "@/hooks/useRemote";
import CandidateApplicationOverview from "./CandidateApplicationOverview";

// The dashboard loads the summary, because it also decides the next step from it.
function Overview() {
  return <CandidateApplicationOverview summary={useRemote((o) => trackingApi.dashboard(o), [])} />;
}

describe("CandidateApplicationOverview", () => {
  it("shows server application counts, links to pending invitations and lists the newest applications", async () => {
    setTokens({ access: "access", refresh: "refresh" });
    server.use(route.get("/candidate/dashboard/", () => json({
      counts: { Submitted: 2, Reviewing: 1, "Interview scheduled": 1 },
      total: 4,
      pending_invitations: [{ application_id: "app-1", reference: "IH-001", job_title: "Frontend Engineer", company_name: "Acme", kind: "technical", expires_at: "2026-11-20T10:00:00Z" }],
      recent_mock_sessions: [], unread_notifications: 0, profile: { percent: 100, missing: [] },
    })));
    server.use(route.get("/candidate/applications/", () => json({ count: 4, next: null, previous: null, results: [
      { id: "app-1", reference: "IH-001", job_title: "Frontend Engineer", company_name: "Acme", applied_at: "2026-11-01T10:00:00Z", status: "interview", status_label: "Interview scheduled", current_stage: "technical", pending_invitation: true },
      { id: "app-2", reference: "IH-002", job_title: "Data Analyst", company_name: "Globex", applied_at: "2026-11-02T10:00:00Z", status: "under_review", status_label: "Reviewing", current_stage: "cv", pending_invitation: false },
    ] })));
    render(<MemoryRouter><Overview /></MemoryRouter>);
    expect(await screen.findByText("Frontend Engineer")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("technical")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /frontend engineeracmetechnical/i })).toHaveAttribute("href", "/candidate/applications/app-1");
    expect(await screen.findByText("Data Analyst")).toBeInTheDocument();
    expect(screen.getAllByText("Frontend Engineer")).toHaveLength(1);
    expect(screen.getByRole("img", { name: "Stage 1 of 4" })).toBeInTheDocument();
  });
});
