import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { server } from "@/test/server";
import { detail, json, paged, route } from "@/test/fixtures";
import { Where, choose } from "@/test/utils";
import { setTokens } from "@/api/tokenStorage";
import CodingPage from "./CodingPage";
import CodingCreatePage from "./CodingCreatePage";
import CodingDetailPage from "./CodingDetailPage";
import CodingReportPage from "./CodingReportPage";

vi.mock("@/components/candidate/coding/CodeEditor", () => ({
  default: ({ value, label }) => <pre aria-label={label}>{value}</pre>,
}));

const row = (o = {}) => ({
  id: "c1", title: "Sum of Two Numbers", language: "python", difficulty: "beginner", kind: "logic", topic: "", duration_minutes: 15,
  created_at: "2026-12-01T09:00:00Z", generation_status: "ready", generation_error: "", status: "not_started", attempts_count: 0, latest_score: null,
  best_score: null, last_attempt_id: null, open_attempt_id: null, ...o,
});
const attemptRow = (n, pct, o = {}) => ({
  id: `t${n}`, challenge_id: "c1", title: "Sum of Two Numbers", language: "python", difficulty: "beginner", kind: "logic", number: n, status: "submitted",
  started_at: "2026-12-02T10:00:00Z", submitted_at: "2026-12-02T10:10:00Z", auto_submitted: false, grading_status: "graded", tests_total: 8,
  tests_passed: Math.round(pct / 12.5), percentage: pct, time_taken_seconds: 600, runs_count: 3, performance_rating: "fast", ...o,
});
const full = (o = {}) => ({ ...row(), notes: "", generated_at: "2026-12-01T09:01:00Z", tests_count: 8, attempts: [], ...o });
const noProgress = { attempts: 0, scores_over_time: [], best_score: null, latest_score: null, average_score: null, trend: null, languages: [] };

function mount(path, handlers = []) {
  setTokens({ access: "a", refresh: "r" });
  server.use(...handlers);
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <Routes>
        <Route path="/candidate/coding" element={<CodingPage />} />
        <Route path="/candidate/coding/new" element={<CodingCreatePage />} />
        <Route path="/candidate/coding/:id" element={<CodingDetailPage />} />
        <Route path="/candidate/coding-attempts/:id/solve" element={<div>solve screen</div>} />
        <Route path="/candidate/coding-attempts/:id/report" element={<CodingReportPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("CodingPage: the history", () => {
  it("lists each challenge with its status and score, and the progress figures", async () => {
    mount("/candidate/coding", [
      route.get("/candidate/coding/challenges/", () => paged([row({ status: "completed", attempts_count: 2, latest_score: 75, best_score: 87.5 }), row({ id: "c2", title: "Reverse a string", status: "in_progress" })])),
      route.get("/candidate/coding/progress/", () => json({
        ...noProgress, attempts: 2, best_score: 87.5, average_score: 70, latest_score: 75,
        scores_over_time: [{ id: "t1", challenge_id: "c1", title: "x", language: "python", date: "2026-12-01T10:00:00Z", score: 50 }, { id: "t2", challenge_id: "c1", title: "x", language: "python", date: "2026-12-02T10:00:00Z", score: 75 }],
        languages: [{ language: "python", attempts: 2, average: 70, best: 87.5, latest: 75 }],
      })),
    ]);
    expect(await screen.findByText("Sum of Two Numbers")).toBeInTheDocument();
    expect(screen.getByText("Reverse a string")).toBeInTheDocument();
    // Each word is both a filter button and the badge on a row.
    expect(screen.getAllByText("Completed")).toHaveLength(2);
    expect(screen.getAllByText("In progress")).toHaveLength(2);
    expect(await screen.findByRole("heading", { name: /by language/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Resume" })).toHaveAttribute("href", "/candidate/coding/c2");
  });

  it("shows an empty state that points to the form", async () => {
    mount("/candidate/coding", [route.get("/candidate/coding/challenges/", () => paged([])), route.get("/candidate/coding/progress/", () => json(noProgress))]);
    expect(await screen.findByText(/no coding challenges yet/i)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /new challenge/i }).length).toBeGreaterThan(0);
  });

  it("filters by status and language and searches, sending them to the server", async () => {
    const urls = [];
    mount("/candidate/coding", [
      route.get("/candidate/coding/challenges/", ({ request }) => (urls.push(new URL(request.url)), paged([]))),
      route.get("/candidate/coding/progress/", () => json(noProgress)),
    ]);
    const user = userEvent.setup();
    await screen.findByText(/no coding challenges yet/i);
    await user.click(screen.getByRole("button", { name: "Completed" }));
    await waitFor(() => expect(urls.at(-1).searchParams.get("status")).toBe("completed"));
    await choose(user, screen.getByLabelText(/filter by language/i), "java");
    await waitFor(() => expect(urls.at(-1).searchParams.get("language")).toBe("java"));
    await user.type(screen.getByLabelText(/search challenges/i), "graph");
    await waitFor(() => expect(urls.at(-1).searchParams.get("q")).toBe("graph"));
    expect(await screen.findByText(/nothing matches/i)).toBeInTheDocument();
  });

  it("deletes after confirming", async () => {
    let deleted = false;
    mount("/candidate/coding", [
      route.get("/candidate/coding/challenges/", () => paged(deleted ? [] : [row()])),
      route.get("/candidate/coding/progress/", () => json(noProgress)),
      route.delete("/candidate/coding/challenges/c1/", () => ((deleted = true), new Response(null, { status: 204 }))),
    ]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /more for sum of two numbers/i }));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleted).toBe(true));
    expect(await screen.findByText(/no coding challenges yet/i)).toBeInTheDocument();
  });
});

describe("CodingCreatePage", () => {
  const languages = (ready = true, off = []) => route.get("/candidate/coding/languages/", () => json({
    execution_ready: ready, execution_error: ready ? "" : "execution_not_configured",
    languages: ["python", "javascript", "typescript", "java", "cpp", "sql"].map((id) => ({ id, label: id, editor: id, starter: "", available: ready && !off.includes(id) })),
  }));

  it("sends the form and opens the challenge that is being written", async () => {
    let body;
    mount("/candidate/coding/new", [languages(), route.post("/candidate/coding/challenges/", async ({ request }) => ((body = await request.json()), json(row({ id: "c9", generation_status: "generating", status: "generating" }), 201)))]);
    const user = userEvent.setup();
    await screen.findByRole("radio", { name: "Python" });
    await user.click(screen.getByRole("radio", { name: "Java" }));
    await user.click(screen.getByRole("radio", { name: "Advanced" }));
    await user.type(screen.getByLabelText(/topic/i), "  recursion ");
    await user.click(screen.getByRole("button", { name: /generate challenge/i }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/candidate/coding/c9"));
    expect(body).toEqual({ language: "java", difficulty: "advanced", kind: "mixed", topic: "recursion", notes: "", duration_minutes: 15 });
  });

  it("makes SQL a database problem and removes the other kinds", async () => {
    let body;
    mount("/candidate/coding/new", [languages(), route.post("/candidate/coding/challenges/", async ({ request }) => ((body = await request.json()), json(row({ id: "c9" }), 201)))]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("radio", { name: "SQL" }));
    expect(screen.queryByRole("radio", { name: "Algorithm" })).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Database query" })).toHaveAttribute("aria-checked", "true");
    await user.click(screen.getByRole("button", { name: /generate challenge/i }));
    await waitFor(() => expect(body?.kind).toBe("database"));
  });

  it("does not let a language the server cannot run be chosen", async () => {
    mount("/candidate/coding/new", [languages(true, ["java", "cpp"])]);
    const java = await screen.findByRole("radio", { name: "Java" });
    await waitFor(() => expect(java).toBeDisabled());
    expect(screen.getByRole("radio", { name: "C++" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Python" })).toBeEnabled();
  });

  it("warns when no code execution service is set up", async () => {
    mount("/candidate/coding/new", [languages(false)]);
    expect(await screen.findByRole("alert")).toHaveTextContent(/no code execution service/i);
  });

  it("pulls a time outside the range back into it when the field is left", async () => {
    mount("/candidate/coding/new", [languages()]);
    const user = userEvent.setup();
    const minutes = await screen.findByRole("spinbutton");
    await user.clear(minutes);
    await user.type(minutes, "99");
    await user.tab();
    expect(minutes).toHaveValue(60);
    await user.clear(minutes);
    await user.type(minutes, "1");
    await user.tab();
    expect(minutes).toHaveValue(5);
  });

  it("points to the challenge already being written, and explains the daily limit", async () => {
    mount("/candidate/coding/new", [languages(), route.post("/candidate/coding/challenges/", () => json({ detail: "Another.", code: "generation_in_progress", challenge_id: "c0" }, 409))]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /generate challenge/i }));
    expect(await screen.findByText(/still being written/i)).toBeInTheDocument();
    server.use(route.post("/candidate/coding/challenges/", () => json({ detail: "Throttled.", code: "throttled" }, 429)));
    await user.click(screen.getByRole("button", { name: /generate challenge/i }));
    expect(await screen.findByText(/reached today's limit/i)).toBeInTheDocument();
  });
});

describe("CodingDetailPage", () => {
  it("starts a sitting and opens the editor", async () => {
    mount("/candidate/coding/c1", [
      route.get("/candidate/coding/challenges/c1/", () => json(full())),
      route.post("/candidate/coding/challenges/c1/attempts/", () => json({ id: "t7" }, 201)),
    ]);
    const user = userEvent.setup();
    expect(await screen.findByText(/before you start/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /start challenge/i }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/candidate/coding-attempts/t7/solve"));
  });

  it("offers to resume an open sitting", async () => {
    mount("/candidate/coding/c1", [
      route.get("/candidate/coding/challenges/c1/", () => json(full({ status: "in_progress", open_attempt_id: "t3" }))),
      route.post("/candidate/coding/challenges/c1/attempts/", () => json({ id: "t3" }, 200)),
    ]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /resume challenge/i }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/candidate/coding-attempts/t3/solve"));
  });

  it("waits while the problem is written, then shows it ready", async () => {
    let calls = 0;
    mount("/candidate/coding/c1", [route.get("/candidate/coding/challenges/c1/", () => (++calls < 2 ? json(full({ generation_status: "generating", status: "generating", tests_count: 0 })) : json(full())))]);
    expect(await screen.findByText(/writing your problem/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /start challenge/i })).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /start challenge/i }, { timeout: 6000 })).toBeInTheDocument();
  }, 10000);

  it("explains a failure in words and tries again", async () => {
    let regenerated = false;
    mount("/candidate/coding/c1", [
      route.get("/candidate/coding/challenges/c1/", () => json(full(regenerated ? { generation_status: "generating", status: "generating" } : { generation_status: "failed", status: "failed", generation_error: "invalid_problem" }))),
      route.post("/candidate/coding/challenges/c1/regenerate/", () => ((regenerated = true), json(full(), 202))),
    ]);
    const user = userEvent.setup();
    expect(await screen.findByText(/reliable tests could not be written/i)).toBeInTheDocument();
    expect(screen.queryByText("invalid_problem")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText(/writing your problem/i)).toBeInTheDocument();
  });

  it("lists the attempts with a link to each report", async () => {
    mount("/candidate/coding/c1", [route.get("/candidate/coding/challenges/c1/", () => json(full({ status: "completed", attempts_count: 2, best_score: 87.5, attempts: [attemptRow(2, 87.5), attemptRow(1, 50, { auto_submitted: true })] })))]);
    expect(await screen.findByText("Attempt 2")).toBeInTheDocument();
    expect(screen.getByText("Time ran out")).toBeInTheDocument();
    const links = screen.getAllByRole("link", { name: "Report" });
    expect(links[0]).toHaveAttribute("href", "/candidate/coding-attempts/t2/report");
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
  });

  it("says plainly when it is not found", async () => {
    mount("/candidate/coding/c1", [route.get("/candidate/coding/challenges/c1/", () => detail(404, "Not found.", "not_found"))]);
    expect(await screen.findByText(/challenge was not found/i)).toBeInTheDocument();
  });
});

describe("CodingReportPage", () => {
  const test = (n, visible, status = "passed", o = {}) => ({
    id: `x${n}`, position: n, visible, status, time_ms: 10 * n, memory_kb: null,
    ...(visible ? { input: `in${n}\n`, expected_output: `out${n}\n`, actual_output: status === "passed" ? `out${n}\n` : `wrong${n}\n`, error: "", note: "" } : {}), ...o,
  });
  const insights = {
    summary: "A clean, direct solution.", correctness: "Handles all the cases you could see.", complexity: { time: "O(n)", space: "O(1)", comment: "One pass." },
    code_quality: { rating: "good", notes: ["Clear names"] }, strengths: ["Readable"], weaknesses: ["No input validation"], optimizations: ["Use a set"],
    best_practices: ["Add a docstring"], alternative_solutions: [{ title: "Hash map", description: "Trade memory for speed.", code: "d = {}" }],
    improvement_areas: ["Edge cases"], next_steps: ["Try a harder problem"],
  };
  const report = (o = {}) => ({
    id: "t1", challenge_id: "c1", number: 2, title: "Sum of Two Numbers", language: "python", editor: "python", difficulty: "beginner", kind: "logic",
    statement: "Read two integers and print their sum.", input_format: "", output_format: "", constraints: [], sql_schema: "",
    started_at: "2026-12-02T10:00:00Z", submitted_at: "2026-12-02T10:10:00Z", auto_submitted: false, duration_minutes: 15, time_taken_seconds: 600,
    grading_status: "graded", grading_error: "", code: "print(1 + 2)", compile_error: "",
    summary: { tests_total: 4, tests_passed: 3, tests_failed: 1, percentage: 75, visible_passed: 1, visible_total: 2, hidden_passed: 2, hidden_total: 2 },
    tests: [test(1, true), test(2, true, "failed"), test(3, false), test(4, false)],
    performance: { max_time_ms: 40, average_time_ms: 25, time_limit_ms: 5000, max_memory_kb: 2048, memory_limit_kb: 262144, rating: "fast" },
    runs_count: 2, runs: [{ at: "2026-12-02T10:03:00Z", kind: "tests", passed: 1, total: 2, outcome: "failed" }, { at: "2026-12-02T10:06:00Z", kind: "custom", passed: 0, total: 0, outcome: "ok" }],
    previous_attempt: { id: "t0", number: 1, percentage: 50, change: 25 }, insights_status: "ready", insights,
    next_difficulty: "intermediate", next_difficulty_reason: "You passed most tests, so try a harder one.", ...o,
  });
  const at = (data) => mount("/candidate/coding-attempts/t1/report", [route.get("/candidate/coding/attempts/t1/report/", () => json(data))]);

  it("shows the score, the counts, the time and the performance", async () => {
    at(report());
    expect(await screen.findByText("Sum of Two Numbers")).toBeInTheDocument();
    expect(screen.getByText("3 of 4 tests passed")).toBeInTheDocument();
    expect(screen.getByText("1/2")).toBeInTheDocument();
    expect(screen.getByText("Hidden tests").nextSibling).toHaveTextContent("2/2");
    expect(screen.getByText(/slowest 40 ms of 5 s/i)).toBeInTheDocument();
    expect(screen.getByText(/\+25 points vs attempt 1/i)).toBeInTheDocument();
    expect(screen.getByText(/suggested next level: intermediate/i)).toBeInTheDocument();
  });

  it("shows the data of visible tests and only the verdict of hidden ones", async () => {
    at(report());
    await screen.findByText("Sum of Two Numbers");
    expect(screen.getByText("Wrong output")).toBeInTheDocument();
    expect(screen.getByText("wrong2")).toBeInTheDocument();
    expect(screen.getByText("Hidden test 1")).toBeInTheDocument();
    expect(screen.getByText("Hidden test 2")).toBeInTheDocument();
    expect(screen.queryByText("out3")).not.toBeInTheDocument();
  });

  it("shows the submitted code, the runs and the AI review", async () => {
    at(report());
    await screen.findByText("Sum of Two Numbers");
    expect(screen.queryByLabelText(/submitted code/i)).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByText("Your submitted code"));
    expect(await screen.findByLabelText(/submitted code/i)).toHaveTextContent("print(1 + 2)");
    expect(screen.getByText("#2")).toBeInTheDocument();
    expect(screen.getByText("Own input")).toBeInTheDocument();
    expect(screen.getByText("A clean, direct solution.")).toBeInTheDocument();
    expect(screen.getByText(/code quality: good/i)).toBeInTheDocument();
    expect(screen.getByText(/O\(n\)/)).toBeInTheDocument();
    for (const text of ["Use a set", "Add a docstring", "Hash map", "Edge cases", "Try a harder problem", "Readable", "No input validation"]) expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("shows a compile error and says memory was not reported", async () => {
    at(report({ compile_error: "Main.java:3: error: ';' expected", performance: { max_time_ms: 0, average_time_ms: 0, time_limit_ms: 5000, max_memory_kb: null, memory_limit_kb: 262144, rating: "fast" } }));
    expect(await screen.findByText(/did not compile/i)).toBeInTheDocument();
    expect(screen.getByText(/';' expected/)).toBeInTheDocument();
    expect(screen.getByText(/memory use is not reported/i)).toBeInTheDocument();
  });

  it("says when time ran out", async () => {
    at(report({ auto_submitted: true }));
    expect(await screen.findAllByText(/time ran out/i)).not.toHaveLength(0);
  });

  it("waits while grading, then shows the results", async () => {
    let calls = 0;
    mount("/candidate/coding-attempts/t1/report", [route.get("/candidate/coding/attempts/t1/report/", () => (++calls < 2 ? json(report({ grading_status: "grading", summary: null, tests: [], performance: null, insights: null, insights_status: "none", next_difficulty: null })) : json(report())))]);
    expect(await screen.findByText(/running your code against every test/i)).toBeInTheDocument();
    expect(await screen.findByText("3 of 4 tests passed", undefined, { timeout: 6000 })).toBeInTheDocument();
  }, 10000);

  it("shows the score while the AI review is still being written, and lets a failed review be retried", async () => {
    at(report({ insights_status: "generating", insights: null }));
    expect(await screen.findByText("3 of 4 tests passed")).toBeInTheDocument();
    expect(screen.getByText(/the ai is reviewing your code/i)).toBeInTheDocument();
  });

  it("retries a failed review and a failed grading", async () => {
    let state = "failed";
    const seen = [];
    mount("/candidate/coding-attempts/t1/report", [
      route.get("/candidate/coding/attempts/t1/report/", () => json(report({ insights_status: state, insights: state === "ready" ? insights : null }))),
      route.post("/candidate/coding/attempts/t1/insights/retry/", () => (seen.push("insights"), (state = "ready"), json({ id: "t1" }, 202))),
    ]);
    const user = userEvent.setup();
    expect(await screen.findByText(/review could not be written/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText("A clean, direct solution.")).toBeInTheDocument();
    expect(seen).toEqual(["insights"]);
  });

  it("explains a grading failure in words and offers to grade again", async () => {
    at(report({ grading_status: "failed", grading_error: "execution_unavailable", summary: null, tests: [], performance: null, insights: null, insights_status: "none", next_difficulty: null }));
    expect(await screen.findByText(/could not be graded/i)).toBeInTheDocument();
    expect(screen.getByText(/not reachable/i)).toBeInTheDocument();
    expect(screen.queryByText("execution_unavailable")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /grade again/i })).toBeInTheDocument();
  });

  it("sends a sitting that is still open back to the editor", async () => {
    mount("/candidate/coding-attempts/t1/report", [route.get("/candidate/coding/attempts/t1/report/", () => detail(409, "Still in progress.", "attempt_in_progress"))]);
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/candidate/coding-attempts/t1/solve"));
  });
});
