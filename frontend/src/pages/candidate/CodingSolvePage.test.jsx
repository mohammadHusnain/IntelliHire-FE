import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { server } from "@/test/server";
import { detail, json, route } from "@/test/fixtures";
import { Where } from "@/test/utils";
import { setTokens } from "@/api/tokenStorage";
import CodingSolvePage from "./CodingSolvePage";

// CodeMirror needs a real layout engine; the page only cares that it shows the code and reports edits.
vi.mock("@/components/candidate/coding/CodeEditor", () => ({
  default: ({ value, onChange, readOnly, label }) => (
    <textarea aria-label={label} value={value} readOnly={readOnly} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));

const problem = (o = {}) => ({
  title: "Sum of Two Numbers", language: "python", editor: "python", difficulty: "beginner", kind: "logic",
  statement: "Read two integers and print their sum.", input_format: "Two integers on one line.", output_format: "One integer.",
  constraints: ["-1000 <= a, b <= 1000"], sql_schema: "", order_matters: false,
  visible_tests: [{ id: "v1", position: 1, input: "1 2\n", expected_output: "3\n" }, { id: "v2", position: 2, input: "5 5\n", expected_output: "10\n" }],
  hidden_tests_count: 4, ...o,
});

const sitting = (o = {}) => ({
  id: "t1", challenge_id: "c1", number: 1, status: "in_progress", started_at: "2026-12-03T10:00:00Z", deadline: "2026-12-03T10:15:00Z",
  server_time: "2026-12-03T10:00:05Z", remaining_seconds: 900, duration_minutes: 15, code: "# start\n", runs_count: 0, runs_left: 60,
  grading_status: "none", problem: problem(), ...o,
});

const testsRun = (o = {}) => ({
  kind: "tests", passed: 2, total: 2, outcome: "passed", runs_left: 59,
  results: [
    { test_id: "v1", position: 1, status: "passed", time_ms: 12, memory_kb: null, input: "1 2\n", expected_output: "3\n", actual: "3\n", error: "" },
    { test_id: "v2", position: 2, status: "passed", time_ms: 9, memory_kb: null, input: "5 5\n", expected_output: "10\n", actual: "10\n", error: "" },
  ], ...o,
});

function mount(handlers = []) {
  setTokens({ access: "a", refresh: "r" });
  server.use(...handlers);
  render(
    <MemoryRouter initialEntries={["/candidate/coding-attempts/t1/solve"]}>
      <Where />
      <Routes>
        <Route path="/candidate/coding-attempts/:id/solve" element={<CodingSolvePage />} />
        <Route path="/candidate/coding-attempts/:id/report" element={<div>report page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

const get = () => route.get("/candidate/coding/attempts/t1/", () => json(sitting()));

describe("CodingSolvePage", () => {
  it("shows the problem, the visible examples, the editor with the saved code and the time left", async () => {
    mount([get()]);
    expect(await screen.findByRole("heading", { name: "Sum of Two Numbers" })).toBeInTheDocument();
    expect(screen.getByText(/read two integers/i)).toBeInTheDocument();
    expect(screen.getByText("-1000 <= a, b <= 1000")).toBeInTheDocument();
    expect(screen.getByText("Example 1: input")).toBeInTheDocument();
    expect(screen.getByText("Example 2: input")).toBeInTheDocument();
    expect(await screen.findByLabelText(/python code editor/i)).toHaveValue("# start\n");
    expect(screen.getByRole("timer")).toHaveTextContent(/^(14:5\d|15:00)$/);
    expect(screen.getByText(/4 more hidden tests/i)).toBeInTheDocument();
    expect(screen.getByText("60 runs left")).toBeInTheDocument();
  });

  it("never shows hidden test data or a reference solution", async () => {
    mount([get()]);
    await screen.findByRole("heading", { name: "Sum of Two Numbers" });
    expect(document.body.textContent).not.toMatch(/reference|hidden test 1|solution:/i);
  });

  it("saves the code a moment after typing", async () => {
    let body;
    mount([get(), route.put("/candidate/coding/attempts/t1/code/", async ({ request }) => ((body = await request.json()), json({ saved: true })))]);
    fireEvent.change(await screen.findByLabelText(/python code editor/i), { target: { value: "print(sum(map(int, input().split())))" } });
    expect(screen.getByText("Saving")).toBeInTheDocument();
    await waitFor(() => expect(body).toEqual({ code: "print(sum(map(int, input().split())))" }), { timeout: 3000 });
    expect(await screen.findByText("Saved")).toBeInTheDocument();
  });

  it("runs the visible tests and shows expected against actual output", async () => {
    let body;
    mount([get(), route.post("/candidate/coding/attempts/t1/run/", async ({ request }) => ((body = await request.json()), json(testsRun())))]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /run tests/i }));
    expect(await screen.findByText("2 of 2 visible tests passed")).toBeInTheDocument();
    expect(body).toEqual({ code: "# start\n" });
    expect(screen.getAllByText("Expected output").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Your output")).toHaveLength(2);
    expect(screen.getByText("59 runs left")).toBeInTheDocument();
    expect(screen.getByText("All passed")).toBeInTheDocument();
  });

  it("shows a wrong answer and a runtime error without hiding the data", async () => {
    mount([
      get(),
      route.post("/candidate/coding/attempts/t1/run/", () => json(testsRun({
        passed: 0, outcome: "failed",
        results: [
          { test_id: "v1", position: 1, status: "failed", time_ms: 11, memory_kb: null, input: "1 2\n", expected_output: "3\n", actual: "12\n", error: "" },
          { test_id: "v2", position: 2, status: "error", time_ms: 8, memory_kb: null, input: "5 5\n", expected_output: "10\n", actual: "", error: "ValueError: bad input" },
        ],
      }))),
    ]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /run tests/i }));
    expect(await screen.findByText("Wrong output")).toBeInTheDocument();
    expect(screen.getByText("Runtime error")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("ValueError: bad input")).toBeInTheDocument();
    expect(screen.getByText("Not yet")).toBeInTheDocument();
  });

  it("shows a compile error instead of test results", async () => {
    mount([get(), route.post("/candidate/coding/attempts/t1/run/", () => json(testsRun({
      passed: 0, outcome: "compile_error",
      results: [{ test_id: "v1", position: 1, status: "compile_error", time_ms: 0, memory_kb: null, input: "1 2\n", expected_output: "3\n", actual: "", error: "Main.java:3: error: ';' expected" }],
    })))]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /run tests/i }));
    expect(await screen.findAllByText("Did not compile")).toHaveLength(2); // the summary and the test's verdict
    expect(screen.getByText(/';' expected/)).toBeInTheDocument();
  });

  it("runs once on the candidate's own input", async () => {
    let body;
    mount([get(), route.post("/candidate/coding/attempts/t1/run/", async ({ request }) => ((body = await request.json()), json({
      kind: "custom", runs_left: 59, custom: { status: "ok", stdout: "42\n", stderr: "", time_ms: 10, memory_kb: null },
    })))]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("tab", { name: /custom input/i }));
    await user.type(screen.getByLabelText(/your own input/i), "40 2");
    await user.click(screen.getByRole("button", { name: /run with this input/i }));
    expect(await screen.findByText("Ran on your input")).toBeInTheDocument();
    expect(body).toEqual({ code: "# start\n", stdin: "40 2" });
    expect(screen.getByText("42")).toBeInTheDocument();
  });

  it("says plainly when the sandbox is unavailable and keeps the code", async () => {
    mount([get(), route.post("/candidate/coding/attempts/t1/run/", () => detail(503, "No sandbox.", "execution_unavailable"))]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /run tests/i }));
    expect(await screen.findByText(/cannot be run right now/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/python code editor/i)).toHaveValue("# start\n");
    expect(screen.getByRole("button", { name: /run tests/i })).toBeEnabled();
  });

  it("disables Run when every run is used, but still allows Submit", async () => {
    mount([route.get("/candidate/coding/attempts/t1/", () => json(sitting({ runs_left: 0, runs_count: 60 })))]);
    await screen.findByRole("heading", { name: "Sum of Two Numbers" });
    expect(screen.getByRole("button", { name: /run tests/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^submit$/i })).toBeEnabled();
  });

  it("asks before submitting, sends the final code, then opens the report", async () => {
    let body;
    mount([get(), route.post("/candidate/coding/attempts/t1/submit/", async ({ request }) => ((body = await request.json()), json({ id: "t1" })))]);
    const user = userEvent.setup();
    fireEvent.change(await screen.findByLabelText(/python code editor/i), { target: { value: "print(3)" } });
    await user.click(screen.getByRole("button", { name: /^submit$/i }));
    expect(await screen.findByText(/graded against all the tests/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /submit solution/i }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/candidate/coding-attempts/t1/report"));
    expect(body).toEqual({ code: "print(3)" });
  });

  it("can be cancelled from the confirmation", async () => {
    mount([get()]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /^submit$/i }));
    await user.click(await screen.findByRole("button", { name: /cancel/i }));
    expect(screen.getByTestId("where")).toHaveTextContent("/solve");
  });

  it("keeps the code and says so when a manual submit fails", async () => {
    mount([get(), route.post("/candidate/coding/attempts/t1/submit/", () => json({ detail: "Server error", code: "error" }, 500))]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /^submit$/i }));
    await user.click(await screen.findByRole("button", { name: /submit solution/i }));
    expect(await screen.findByText(/something went wrong/i)).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/solve");
    expect(screen.getByRole("button", { name: /^submit$/i })).toBeEnabled();
  });

  it("submits by itself when the time runs out", async () => {
    let submitted = 0;
    mount([
      route.get("/candidate/coding/attempts/t1/", () => json(sitting({ remaining_seconds: 1 }))),
      route.post("/candidate/coding/attempts/t1/submit/", () => (submitted++, json({ id: "t1" }))),
    ]);
    await screen.findByRole("heading", { name: "Sum of Two Numbers" });
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/report"), { timeout: 5000 });
    expect(submitted).toBe(1);
  });

  it("keeps trying to submit when the time is up and the server fails", async () => {
    let calls = 0;
    mount([
      route.get("/candidate/coding/attempts/t1/", () => json(sitting({ remaining_seconds: 1 }))),
      route.post("/candidate/coding/attempts/t1/submit/", () => (++calls < 2 ? json({ detail: "Server error", code: "error" }, 500) : json({ id: "t1" }))),
    ]);
    await screen.findByRole("heading", { name: "Sum of Two Numbers" });
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/report"), { timeout: 9000 });
    expect(calls).toBe(2);
  }, 12000);

  it("goes straight to the report when the sitting is already over", async () => {
    mount([route.get("/candidate/coding/attempts/t1/", () => json(sitting({ status: "submitted", problem: null, remaining_seconds: 0 })))]);
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/report"));
  });

  it("goes to the report when a save finds the time already up", async () => {
    mount([get(), route.put("/candidate/coding/attempts/t1/code/", () => detail(409, "This attempt is already finished.", "attempt_closed"))]);
    fireEvent.change(await screen.findByLabelText(/python code editor/i), { target: { value: "x = 1" } });
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/report"), { timeout: 3000 });
  });

  it("says when the code could not be saved, and keeps it on screen", async () => {
    mount([get(), route.put("/candidate/coding/attempts/t1/code/", () => json({ detail: "Server error", code: "error" }, 500))]);
    fireEvent.change(await screen.findByLabelText(/python code editor/i), { target: { value: "x = 1" } });
    expect(await screen.findByText(/not saved, retrying/i, undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByLabelText(/python code editor/i)).toHaveValue("x = 1");
  });

  it("shows the SQL tables and what the row order means", async () => {
    mount([route.get("/candidate/coding/attempts/t1/", () => json(sitting({
      problem: problem({ language: "sql", editor: "sql", kind: "database", sql_schema: "CREATE TABLE users (id INTEGER, name TEXT);", order_matters: true }),
    })))]);
    expect(await screen.findByText(/create table users/i)).toBeInTheDocument();
    expect(screen.getByText(/order of the rows is checked/i)).toBeInTheDocument();
    expect(screen.getByText("Example 1: data")).toBeInTheDocument();
  });

  it("shows an error with a retry when the sitting cannot be loaded, and not-found plainly", async () => {
    mount([route.get("/candidate/coding/attempts/t1/", () => detail(404, "Not found.", "not_found"))]);
    expect(await screen.findByText(/this sitting was not found/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
  });
});
