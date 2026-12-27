import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { server } from "@/test/server";
import { detail, json, paged, route } from "@/test/fixtures";
import { Where } from "@/test/utils";
import { setTokens } from "@/api/tokenStorage";
import { useAuthStore } from "@/store/authStore";
import { History, Report, Room, Setup } from "./MockInterviewLive";

const session = (o = {}) => ({
  id: "s1", date: "2026-06-01T09:00:00Z", role_title: "Backend Engineer", interview_type: "role_specific", overall_score: null,
  status: "in_progress", feedback_status: "none", answered_count: 0, question_count: 8, use_cv: false, target_role: { title: "Backend Engineer" },
  started_at: null, completed_at: null, feedback_message: "Feedback is not available yet.", voice_available: false, disclaimer: "Practice only.",
  current_turn: null, report: null, transcript: [], ...o,
});

function mount(path, handlers = []) {
  setTokens({ access: "a", refresh: "r" });
  useAuthStore.setState({ isAuthenticated: true, isInitialized: true, user: { id: "u1", role: "candidate", status: "active", name: "Sara" } });
  server.use(...handlers);
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <Routes>
        <Route path="/candidate/interview/setup" element={<Setup />} />
        <Route path="/candidate/interview/room" element={<Room />} />
        <Route path="/candidate/report/:id" element={<Report />} />
        <Route path="/candidate/reports" element={<History />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Setup: the pre-interview form", () => {
  it("sends the form as the interview details and goes to the room", async () => {
    let body;
    mount("/candidate/interview/setup", [
      route.get("/mock-interviews/roles/", () => paged([{ id: "r1", title: "Frontend Developer", category: "Engineering", focus_skills: ["React"] }])),
      route.post("/mock-interviews/", async ({ request }) => (body = await request.json(), json(session({ id: "s9" }), 201))),
    ]);
    const user = userEvent.setup();
    await user.click(await screen.findByText("Frontend Developer"));
    await user.click(screen.getByRole("radio", { name: "Senior" }));
    await user.click(screen.getByRole("radio", { name: "Mixed" }));
    await user.type(screen.getByLabelText(/anything else/i), "Ask about testing.");
    await user.click(screen.getByRole("button", { name: /continue to the interview/i }));
    await waitFor(() => expect(body).toEqual({
      details: { field: "Engineering", role: "Frontend Developer", focus: [], experience_level: "senior", style: "mixed", notes: "Ask about testing." },
      role_id: "r1", use_cv: false,
    }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/candidate/interview/room?s=s9"));
  });

  it("takes a role in the candidate's own words, with no catalog role", async () => {
    let body;
    mount("/candidate/interview/setup", [
      route.get("/mock-interviews/roles/", () => paged([])),
      route.post("/mock-interviews/", async ({ request }) => (body = await request.json(), json(session(), 201))),
    ]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("radio", { name: "Business" }));
    await user.type(screen.getByLabelText("Your own role"), "Business Developer");
    await user.click(screen.getByRole("button", { name: /continue to the interview/i }));
    await waitFor(() => expect(body).toMatchObject({ details: { field: "Business", role: "Business Developer" }, role_id: null }));
  });

  it("needs a role before anything is sent", async () => {
    let asked = false;
    mount("/candidate/interview/setup", [
      route.get("/mock-interviews/roles/", () => paged([])),
      route.post("/mock-interviews/", () => ((asked = true), json(session(), 201))),
    ]);
    await userEvent.setup().click(await screen.findByRole("button", { name: /continue to the interview/i }));
    expect(await screen.findByText(/choose a role, or type/i)).toBeInTheDocument();
    expect(asked).toBe(false);
  });

  it("says the daily limit has been reached on 429", async () => {
    mount("/candidate/interview/setup", [
      route.get("/mock-interviews/roles/", () => paged([])),
      route.post("/mock-interviews/", () => detail(429, "limit", "daily_limit")),
    ]);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Your own role"), "QA Engineer");
    await user.click(screen.getByRole("button", { name: /continue to the interview/i }));
    expect(await screen.findByText(/reached today's limit/)).toBeInTheDocument();
  });
});

describe("Room: the live practice call", () => {
  it("shows the practice call, ready to start, for an open session", async () => {
    mount("/candidate/interview/room?s=s1", [route.get("/mock-interviews/s1/", () => json(session({ status: "invited", live_seconds: 180 })))]);
    expect(await screen.findByText("Practice interview")).toBeInTheDocument();
    expect(screen.getByText(/lasts about 3 minutes/)).toBeInTheDocument();
    expect(screen.getByText(/only you can see it/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /start the interview/i })).toBeInTheDocument();
  });

  it("sends a finished session to its report instead of the room", async () => {
    mount("/candidate/interview/room?s=s1", [route.get("/mock-interviews/s1/", () => json(session({ status: "completed" })))]);
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/candidate/report/s1"));
  });
});

describe("Report", () => {
  it("says the call is being scored, with no invented score, while it is evaluated", async () => {
    mount("/candidate/report/s1", [route.get("/mock-interviews/s1/", () => json(session({ status: "evaluating", transcript: [{ index: 1, question: "Q?", answer: "A.", answer_source: "voice", score: null, feedback: "", criteria: {} }] })))]);
    expect(await screen.findByText(/being scored/)).toBeInTheDocument();
    expect(screen.getByText("Scoring now")).toBeInTheDocument();
    expect(screen.getByText("A.")).toBeInTheDocument();
  });

  it("shows the KPI scores, recommendations and transcript once evaluated", async () => {
    mount("/candidate/report/s1", [route.get("/mock-interviews/s1/", () => json(session({
      status: "evaluated", feedback_status: "ready", overall_score: 72.5, feedback_message: "",
      details: { field: "Engineering", role: "Backend Engineer", focus: ["Django"], experience_level: "mid", style: "technical" },
      report: { summary: "Clear answers.", strengths: ["Concrete"], weaknesses: [], recommendations: ["Name trade-offs."], metrics: { confidence: { score: 7.5, comment: "Steady." } } },
      transcript: [{ index: 1, question: "Q?", answer: "A.", answer_source: "voice", score: 7, feedback: "", criteria: {} }],
    })))]);
    expect(await screen.findByText("Confidence")).toBeInTheDocument();
    expect(screen.getByText("7.5 / 10")).toBeInTheDocument();
    expect(screen.getByText("Name trade-offs.")).toBeInTheDocument();
    expect(screen.getByText("Overall score")).toBeInTheDocument();
    expect(screen.queryByText(/being scored/)).not.toBeInTheDocument();
  });

  it("offers a retry when feedback failed", async () => {
    let hits = 0;
    mount("/candidate/report/s1", [
      route.get("/mock-interviews/s1/", () => json(session({ status: "completed", feedback_status: "failed" }))),
      route.post("/mock-interviews/s1/feedback/retry/", () => (hits += 1, json({ detail: "Feedback queued." }, 202))),
    ]);
    await userEvent.setup().click(await screen.findByRole("button", { name: /try feedback again/i }));
    await waitFor(() => expect(hits).toBe(1));
  });

  it("treats another candidate's session as not found", async () => {
    mount("/candidate/report/s9", [route.get("/mock-interviews/s9/", () => detail(404, "Not found.", "not_found"))]);
    expect(await screen.findByText("This session was not found.")).toBeInTheDocument();
  });
});

describe("History", () => {
  it("lists sessions with a resume link for an open one, and progress with an empty state", async () => {
    mount("/candidate/reports", [
      route.get("/mock-interviews/", () => paged([session(), session({ id: "s2", status: "completed", overall_score: 72, feedback_status: "ready" })])),
      route.get("/mock-interviews/progress/", () => json({ scored_sessions: 0, scores_over_time: [], dimension_averages: {}, best_score: null, latest_score: null, trend: null })),
    ]);
    expect(await screen.findByRole("link", { name: "Resume" })).toHaveAttribute("href", "/candidate/interview/room?s=s1");
    expect(screen.getByRole("link", { name: "Open" })).toHaveAttribute("href", "/candidate/report/s2");
    expect(screen.getByText("Needs 4 scored sessions")).toBeInTheDocument();
  });

  it("asks before deleting, and does nothing if that is declined", async () => {
    const seen = [];
    mount("/candidate/reports", [
      route.get("/mock-interviews/", () => paged([session({ status: "completed" })])),
      route.get("/mock-interviews/progress/", () => json({ scored_sessions: 0, scores_over_time: [], dimension_averages: {}, best_score: null, latest_score: null, trend: null })),
      route.delete("/mock-interviews/s1/", () => (seen.push(1), new Response(null, { status: 204 }))),
    ]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /^more for/i }));
    await user.click(screen.getByRole("menuitem", { name: "Delete session" }));
    expect(await screen.findByText("Delete this practice session?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Delete this practice session?")).not.toBeInTheDocument();
    expect(seen).toEqual([]);
  });

  it("says when there are no sessions, and deletes one after confirming", async () => {
    let deleted = false;
    mount("/candidate/reports", [
      route.get("/mock-interviews/", () => paged(deleted ? [] : [session({ status: "completed" })])),
      route.get("/mock-interviews/progress/", () => json({ scored_sessions: 0, scores_over_time: [], dimension_averages: {}, best_score: null, latest_score: null, trend: null })),
      route.delete("/mock-interviews/s1/", () => (deleted = true, new Response(null, { status: 204 }))),
    ]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /^more for/i }));
    await user.click(screen.getByRole("menuitem", { name: "Delete session" }));
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleted).toBe(true));
    expect(await screen.findByText("No practice sessions yet")).toBeInTheDocument();
  });
});
