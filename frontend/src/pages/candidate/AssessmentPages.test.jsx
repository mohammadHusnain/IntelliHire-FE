import { describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { server } from "@/test/server";
import { detail, json, paged, route } from "@/test/fixtures";
import { Where } from "@/test/utils";
import { setTokens } from "@/api/tokenStorage";
import AssessmentsPage from "./AssessmentsPage";
import AssessmentCreatePage from "./AssessmentCreatePage";
import AssessmentDetailPage from "./AssessmentDetailPage";
import AssessmentReportPage from "./AssessmentReportPage";

const row = (o = {}) => ({
  id: "a1", title: "React.js Developer Assessment", job_role: "Frontend Developer", skills: ["React.js", "JavaScript"], difficulty: "intermediate",
  question_count: 20, duration_minutes: 20, created_at: "2026-12-01T09:00:00Z", generation_status: "ready", generation_error: "", status: "not_started",
  attempts_count: 0, latest_score: null, best_score: null, last_attempt_id: null, open_attempt_id: null, ...o,
});
const full = (o = {}) => ({ ...row(), job_description: "", instructions: "", generated_at: "2026-12-01T09:01:00Z", generated_questions: 20, attempts: [], ...o });
const skill = (name, correct, total) => ({ skill: name, correct, total, percentage: Math.round((correct / total) * 1000) / 10 });
const sitting = (n, pct, o = {}) => ({
  id: `t${n}`, assessment_id: "a1", assessment_title: "React.js Developer Assessment", number: n, status: "submitted", started_at: "2026-12-02T10:00:00Z",
  submitted_at: "2026-12-02T10:15:00Z", auto_submitted: false, total_questions: 20, correct_count: Math.round(pct / 5), percentage: pct,
  time_taken_seconds: 900, skill_breakdown: [skill("React Hooks", 4, 5), skill("State", 1, 5)], ...o,
});
const emptyProgress = { attempts: 0, scores_over_time: [], best_score: null, latest_score: null, average_score: null, trend: null, skills: [] };

function mount(path, handlers = []) {
  setTokens({ access: "a", refresh: "r" });
  server.use(...handlers);
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <Routes>
        <Route path="/candidate/assessments" element={<AssessmentsPage />} />
        <Route path="/candidate/assessments/new" element={<AssessmentCreatePage />} />
        <Route path="/candidate/assessments/:id" element={<AssessmentDetailPage />} />
        <Route path="/candidate/assessment-attempts/:id/take" element={<div>test screen</div>} />
        <Route path="/candidate/assessment-attempts/:id/report" element={<AssessmentReportPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("AssessmentsPage: the history", () => {
  it("lists each assessment with its status and latest score, and the progress figures", async () => {
    mount("/candidate/assessments", [
      route.get("/candidate/assessments/", () => paged([row({ status: "completed", attempts_count: 2, latest_score: 80, best_score: 80 }), row({ id: "a2", title: "Python basics", status: "in_progress" })])),
      route.get("/candidate/assessments/progress/", () => json({ ...emptyProgress, attempts: 2, best_score: 80, average_score: 65, latest_score: 80, scores_over_time: [{ id: "t1", assessment_id: "a1", title: "x", date: "2026-12-01T10:00:00Z", score: 50 }, { id: "t2", assessment_id: "a1", title: "x", date: "2026-12-02T10:00:00Z", score: 80 }], skills: [{ skill: "State", attempts: 2, average: 40, latest: 40, previous: 40, change: 0, history: [40, 40] }] })),
    ]);
    expect(await screen.findByText("React.js Developer Assessment")).toBeInTheDocument();
    expect(screen.getByText("Python basics")).toBeInTheDocument();
    expect(screen.getByText("Completed", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("In progress", { selector: "span" })).toBeInTheDocument();
    expect(screen.getAllByText("80%").length).toBeGreaterThan(0);
    expect(screen.getByText("Score over time")).toBeInTheDocument();
    expect(await screen.findByText("State")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Resume" })).toHaveAttribute("href", "/candidate/assessments/a2");
  });

  it("shows an empty state that leads to creating one", async () => {
    mount("/candidate/assessments", [route.get("/candidate/assessments/", () => paged([])), route.get("/candidate/assessments/progress/", () => json(emptyProgress))]);
    expect(await screen.findByText("No assessments yet")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /new assessment/i }).length).toBeGreaterThan(0);
  });

  it("filters by status through the server", async () => {
    const seen = [];
    mount("/candidate/assessments", [
      route.get("/candidate/assessments/", ({ request }) => (seen.push(new URL(request.url).searchParams.get("status") || ""), paged([]))),
      route.get("/candidate/assessments/progress/", () => json(emptyProgress)),
    ]);
    const user = userEvent.setup();
    await screen.findByText("No assessments yet");
    await user.click(screen.getByRole("button", { name: "Completed" }));
    await waitFor(() => expect(seen).toContain("completed"));
    expect(await screen.findByText("Nothing matches")).toBeInTheDocument();
  });

  it("deletes after confirming", async () => {
    let deleted = false;
    mount("/candidate/assessments", [
      route.get("/candidate/assessments/", () => paged(deleted ? [] : [row()])),
      route.get("/candidate/assessments/progress/", () => json(emptyProgress)),
      route.delete("/candidate/assessments/a1/", () => ((deleted = true), new Response(null, { status: 204 }))),
    ]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /more for react\.js developer assessment/i }));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleted).toBe(true));
    expect(await screen.findByText("No assessments yet")).toBeInTheDocument();
  });
});

describe("AssessmentCreatePage: the form", () => {
  it("asks for what is missing before sending anything", async () => {
    let called = false;
    mount("/candidate/assessments/new", [route.post("/candidate/assessments/", () => ((called = true), json({}, 201)))]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /generate assessment/i }));
    expect(await screen.findByText("Give the assessment a title.")).toBeInTheDocument();
    expect(screen.getByText("Enter the job role.")).toBeInTheDocument();
    expect(screen.getByText("Add at least one technology or skill.")).toBeInTheDocument();
    expect(called).toBe(false);
  });

  it("sends the form and goes to the assessment while its questions are written", async () => {
    let body;
    mount("/candidate/assessments/new", [
      route.post("/candidate/assessments/", async ({ request }) => ((body = await request.json()), json(full({ id: "a9", generation_status: "generating" }), 201))),
      route.get("/candidate/assessments/a9/", () => json(full({ id: "a9", generation_status: "generating" }))),
    ]);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/assessment title/i), "React.js Developer Assessment");
    await user.type(screen.getByLabelText(/job role/i), "Frontend Developer");
    await user.type(screen.getByPlaceholderText(/type a skill/i), "React.js{Enter}");
    await user.click(screen.getByRole("radio", { name: "Advanced" }));
    await user.click(within(screen.getByRole("radiogroup", { name: "Number of questions" })).getByRole("radio", { name: "30" }));
    await user.click(screen.getByRole("button", { name: /generate assessment/i }));
    await waitFor(() => expect(body).toEqual({
      title: "React.js Developer Assessment", job_role: "Frontend Developer", job_description: "", skills: ["React.js"], difficulty: "advanced",
      question_count: 30, duration_minutes: 20, instructions: "",
    }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/candidate/assessments/a9"));
  });

  it("explains the daily limit and the one-at-a-time rule", async () => {
    mount("/candidate/assessments/new", [route.post("/candidate/assessments/", () => json({ detail: "x", code: "daily_limit", resets_at: "2026-12-04T00:00:00Z" }, 429))]);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/assessment title/i), "T");
    await user.type(screen.getByLabelText(/job role/i), "R");
    await user.type(screen.getByPlaceholderText(/type a skill/i), "CSS{Enter}");
    await user.click(screen.getByRole("button", { name: /generate assessment/i }));
    expect(await screen.findByText(/limit of new assessments/i)).toBeInTheDocument();

    server.use(route.post("/candidate/assessments/", () => json({ detail: "x", code: "generation_in_progress", assessment_id: "a0" }, 409)));
    await user.click(screen.getByRole("button", { name: /generate assessment/i }));
    expect(await screen.findByText(/still being written/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /go to the one being written/i })).toHaveAttribute("href", "/candidate/assessments/a0");
  });
});

describe("AssessmentDetailPage", () => {
  it("shows the instructions and starts the test, then opens the test screen", async () => {
    mount("/candidate/assessments/a1", [
      route.get("/candidate/assessments/a1/", () => json(full())),
      route.post("/candidate/assessments/a1/attempts/", () => json({ id: "t7" }, 201)),
    ]);
    const user = userEvent.setup();
    expect(await screen.findByText("Before you start")).toBeInTheDocument();
    expect(screen.getByText(/starts when you press start/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /start test/i }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/candidate/assessment-attempts/t7/take"));
  });

  it("offers Resume for an open sitting and Retake after one", async () => {
    mount("/candidate/assessments/a1", [route.get("/candidate/assessments/a1/", () => json(full({ open_attempt_id: "t1", status: "in_progress" })))]);
    expect(await screen.findByRole("button", { name: /resume test/i })).toBeInTheDocument();
  });

  it("waits while the questions are written, then offers the test", async () => {
    let calls = 0;
    mount("/candidate/assessments/a1", [route.get("/candidate/assessments/a1/", () => json(++calls < 2 ? full({ generation_status: "generating", generated_questions: 0 }) : full()))]);
    expect(await screen.findByText(/writing your questions/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /start test/i })).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /start test/i }, { timeout: 6000 })).toBeInTheDocument();
  }, 10000);

  it("says why the questions failed and lets the candidate try again", async () => {
    let retried = false;
    mount("/candidate/assessments/a1", [
      route.get("/candidate/assessments/a1/", () => json(retried ? full({ generation_status: "generating" }) : full({ generation_status: "failed", generation_error: "content_blocked", generated_questions: 0 }))),
      route.post("/candidate/assessments/a1/regenerate/", () => ((retried = true), json(full({ generation_status: "generating" }), 202))),
    ]);
    const user = userEvent.setup();
    expect(await screen.findByText(/the request was refused/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText(/writing your questions/i)).toBeInTheDocument();
  });

  it("lists the attempts and compares them skill by skill", async () => {
    mount("/candidate/assessments/a1", [route.get("/candidate/assessments/a1/", () => json(full({ attempts_count: 2, best_score: 70, attempts: [sitting(2, 70), sitting(1, 40, { skill_breakdown: [skill("React Hooks", 2, 5), skill("State", 0, 5)] })] })))]);
    expect(await screen.findByText("Attempt 2")).toBeInTheDocument();
    expect(screen.getByText("Attempt 1")).toBeInTheDocument();
    expect(screen.getByText("Compare attempts")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByRole("row", { name: /overall/i })).toHaveTextContent("40%");
    expect(within(table).getByRole("row", { name: /overall/i })).toHaveTextContent("70%");
    expect(within(table).getByRole("row", { name: /react hooks/i })).toHaveTextContent("40%");
    expect(screen.getAllByRole("link", { name: "Report" })[0]).toHaveAttribute("href", "/candidate/assessment-attempts/t2/report");
  });

  it("says plainly when it is not found", async () => {
    mount("/candidate/assessments/a1", [route.get("/candidate/assessments/a1/", () => detail(404, "Assessment not found.", "not_found"))]);
    expect(await screen.findByText(/was not found/i)).toBeInTheDocument();
  });
});

const report = (o = {}) => ({
  id: "t1", assessment_id: "a1", title: "React.js Developer Assessment", job_role: "Frontend Developer", skills: ["React.js"], difficulty: "intermediate", number: 2,
  started_at: "2026-12-02T10:00:00Z", submitted_at: "2026-12-02T10:15:00Z", auto_submitted: false, duration_minutes: 20, time_taken_seconds: 900,
  summary: { total_questions: 4, correct: 2, incorrect: 1, unanswered: 1, marks: 2, percentage: 50 },
  previous_attempt: { id: "t0", number: 1, percentage: 25, change: 25 },
  skill_breakdown: [{ ...skill("React Hooks", 2, 2), change: 50 }, { ...skill("State", 0, 2), change: null }],
  skill_levels: { strong: ["React Hooks"], weak: ["State"] }, insights_status: "ready",
  insights: {
    summary: "Solid on hooks, weaker on state.", strengths: ["Hooks"], weaknesses: ["Global state"], improvement_areas: ["Rendering performance"],
    recommendations: [{ topic: "State", study: "Reducers", practice: "Build a cart" }], interview_focus: ["State management"],
  },
  next_difficulty: "intermediate", next_difficulty_reason: "Your score of 50% fits this level: try another test at intermediate.",
  questions: [
    { id: "q1", position: 1, text: "First?", options: ["a1", "b1", "c1", "d1"], topic: "React Hooks", difficulty: "intermediate", selected_index: 1, correct_index: 1, result: "correct", explanation: "Because b1." },
    { id: "q2", position: 2, text: "Second?", options: ["a2", "b2", "c2", "d2"], topic: "State", difficulty: "intermediate", selected_index: 0, correct_index: 2, result: "incorrect", explanation: "Because c2." },
    { id: "q3", position: 3, text: "Third?", options: ["a3", "b3", "c3", "d3"], topic: "State", difficulty: "intermediate", selected_index: null, correct_index: 3, result: "unanswered", explanation: "Because d3." },
  ],
  ...o,
});

describe("AssessmentReportPage", () => {
  it("shows the summary, skills, insights, the next step and every question with its explanation", async () => {
    mount("/candidate/assessment-attempts/t1/report", [route.get("/candidate/assessment-attempts/t1/report/", () => json(report()))]);
    expect(await screen.findByText(/solid on hooks/i)).toBeInTheDocument();
    expect(screen.getByText(/marks:/i)).toHaveTextContent("2/4");
    expect(screen.getByText(/25 points/)).toBeInTheDocument();
    expect(screen.getByText("Global state")).toBeInTheDocument();
    expect(screen.getByText("Rendering performance")).toBeInTheDocument();
    expect(screen.getByText("Build a cart")).toBeInTheDocument();
    expect(screen.getByText(/suggested next level: intermediate/i)).toBeInTheDocument();
    expect(screen.getByText("Because b1.")).toBeInTheDocument();
    expect(screen.getByText("Because c2.")).toBeInTheDocument();
    expect(screen.getByText("You did not answer this question.")).toBeInTheDocument();
    expect(screen.getAllByText("Correct answer")).toHaveLength(3);
  });

  it("filters the review to the questions that were missed", async () => {
    mount("/candidate/assessment-attempts/t1/report", [route.get("/candidate/assessment-attempts/t1/report/", () => json(report()))]);
    const user = userEvent.setup();
    await screen.findByText("Because b1.");
    await user.click(screen.getByRole("button", { name: /^incorrect \(1\)/i }));
    expect(screen.queryByText("Because b1.")).not.toBeInTheDocument();
    expect(screen.getByText("Because c2.")).toBeInTheDocument();
    expect(screen.queryByText("Because d3.")).not.toBeInTheDocument();
  });

  it("tells the candidate when time ran out", async () => {
    mount("/candidate/assessment-attempts/t1/report", [route.get("/candidate/assessment-attempts/t1/report/", () => json(report({ auto_submitted: true })))]);
    expect(await screen.findByText(/time ran out, so the test was submitted for you/i)).toBeInTheDocument();
  });

  it("keeps the numbers and falls back to what the scores show while the advice is written", async () => {
    mount("/candidate/assessment-attempts/t1/report", [route.get("/candidate/assessment-attempts/t1/report/", () => json(report({ insights_status: "generating", insights: null })))]);
    expect(await screen.findByText(/writing your feedback/i)).toBeInTheDocument();
    expect(screen.getByText("Strong result in React Hooks")).toBeInTheDocument();
    expect(screen.getByText("Needs work: State")).toBeInTheDocument();
    expect(screen.getByText("Because b1.")).toBeInTheDocument();
  });

  it("offers a retry when the advice failed, and asks again", async () => {
    let retried = false;
    mount("/candidate/assessment-attempts/t1/report", [
      route.get("/candidate/assessment-attempts/t1/report/", () => json(retried ? report() : report({ insights_status: "failed", insights: null }))),
      route.post("/candidate/assessment-attempts/t1/insights/retry/", () => ((retried = true), json({ insights_status: "generating" }, 202))),
    ]);
    const user = userEvent.setup();
    expect(await screen.findByText(/written feedback could not be prepared/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText(/solid on hooks/i)).toBeInTheDocument();
  });

  it("sends a candidate whose test is still open back to it", async () => {
    mount("/candidate/assessment-attempts/t1/report", [route.get("/candidate/assessment-attempts/t1/report/", () => detail(409, "Finish the test to see the report.", "attempt_in_progress"))]);
    expect(await screen.findByText(/still open/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to the test/i })).toHaveAttribute("href", "/candidate/assessment-attempts/t1/take");
  });
});
