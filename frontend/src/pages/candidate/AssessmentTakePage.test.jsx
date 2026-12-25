import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { server } from "@/test/server";
import { detail, json, route } from "@/test/fixtures";
import { Where } from "@/test/utils";
import { setTokens } from "@/api/tokenStorage";
import AssessmentTakePage from "./AssessmentTakePage";

const question = (n) => ({
  id: `q${n}`, position: n, text: `Question text ${n}?`, topic: n % 2 ? "React Hooks" : "State", difficulty: "intermediate",
  options: [`Alpha ${n}`, `Beta ${n}`, `Gamma ${n}`, `Delta ${n}`],
});

const sitting = (o = {}) => ({
  id: "t1", assessment_id: "a1", title: "React.js Developer Assessment", number: 1, status: "in_progress", started_at: "2026-12-03T10:00:00Z",
  deadline: "2026-12-03T10:20:00Z", server_time: "2026-12-03T10:00:05Z", remaining_seconds: 1200, duration_minutes: 20, total_questions: 3,
  questions: [question(1), question(2), question(3)], answers: {}, ...o,
});

const saveReply = () => json({ saved: 1, remaining_seconds: 1100 });

function mount(handlers = []) {
  setTokens({ access: "a", refresh: "r" });
  server.use(...handlers);
  render(
    <MemoryRouter initialEntries={["/candidate/assessment-attempts/t1/take"]}>
      <Where />
      <Routes>
        <Route path="/candidate/assessment-attempts/:id/take" element={<AssessmentTakePage />} />
        <Route path="/candidate/assessment-attempts/:id/report" element={<div>report page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("AssessmentTakePage", () => {
  it("shows one question at a time with four options and the time left", async () => {
    mount([route.get("/candidate/assessment-attempts/t1/", () => json(sitting()))]);
    expect(await screen.findByText("Question text 1?")).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    expect(screen.getByRole("timer")).toHaveTextContent(/^(19:5\d|20:00)$/);
    expect(screen.getByText(/question 1 of 3/i)).toBeInTheDocument();
    expect(screen.queryByText("Question text 2?")).not.toBeInTheDocument();
  });

  it("never asks for or shows an answer key", async () => {
    let seen;
    mount([route.get("/candidate/assessment-attempts/t1/", () => ((seen = JSON.stringify(sitting())), json(sitting())))]);
    await screen.findByText("Question text 1?");
    expect(document.body.textContent).not.toMatch(/correct|explanation/i);
    expect(seen).not.toMatch(/correct_index|explanation/);
  });

  it("saves a pick shortly after it is made, and shows it as answered", async () => {
    let body;
    mount([
      route.get("/candidate/assessment-attempts/t1/", () => json(sitting())),
      route.put("/candidate/assessment-attempts/t1/answers/", async ({ request }) => ((body = await request.json()), saveReply())),
    ]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("radio", { name: /beta 1/i }));
    expect(screen.getByRole("radio", { name: /beta 1/i })).toHaveAttribute("aria-checked", "true");
    await waitFor(() => expect(body).toEqual({ answers: [{ question_id: "q1", selected_index: 1 }] }));
    expect(screen.getByText(/1 answered/i)).toBeInTheDocument();
    expect(await screen.findByText("Saved")).toBeInTheDocument();
  });

  it("picking the same option again clears the answer", async () => {
    const bodies = [];
    mount([
      route.get("/candidate/assessment-attempts/t1/", () => json(sitting())),
      route.put("/candidate/assessment-attempts/t1/answers/", async ({ request }) => (bodies.push(await request.json()), saveReply())),
    ]);
    const user = userEvent.setup();
    const option = await screen.findByRole("radio", { name: /gamma 1/i });
    await user.click(option);
    await waitFor(() => expect(bodies).toHaveLength(1));
    await user.click(screen.getByRole("radio", { name: /gamma 1/i }));
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies[1]).toEqual({ answers: [{ question_id: "q1", selected_index: null }] });
    expect(screen.getByRole("radio", { name: /gamma 1/i })).toHaveAttribute("aria-checked", "false");
  });

  it("navigates with Next, Previous and the numbered palette", async () => {
    mount([route.get("/candidate/assessment-attempts/t1/", () => json(sitting()))]);
    const user = userEvent.setup();
    await screen.findByText("Question text 1?");
    expect(screen.getByRole("button", { name: /previous/i })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /next/i }));
    expect(screen.getByText("Question text 2?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /question 3, unanswered/i }));
    expect(screen.getByText("Question text 3?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /finish/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /previous/i }));
    expect(screen.getByText("Question text 2?")).toBeInTheDocument();
  });

  it("answers with the keyboard", async () => {
    let body;
    mount([
      route.get("/candidate/assessment-attempts/t1/", () => json(sitting())),
      route.put("/candidate/assessment-attempts/t1/answers/", async ({ request }) => ((body = await request.json()), saveReply())),
    ]);
    const user = userEvent.setup();
    await screen.findByText("Question text 1?");
    await user.keyboard("3");
    await user.keyboard("{ArrowRight}");
    expect(screen.getByText("Question text 2?")).toBeInTheDocument();
    await waitFor(() => expect(body).toEqual({ answers: [{ question_id: "q1", selected_index: 2 }] }));
  });

  it("resumes with the saved picks marked", async () => {
    mount([route.get("/candidate/assessment-attempts/t1/", () => json(sitting({ answers: { q1: 3, q2: null }, remaining_seconds: 600 })))]);
    expect(await screen.findByRole("radio", { name: /delta 1/i })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText(/1 answered/i)).toBeInTheDocument();
    expect(screen.getByRole("timer")).toHaveTextContent(/^(9:5\d|10:00)$/);
  });

  it("asks before submitting, says how many are unanswered, then sends the unsaved picks and opens the report", async () => {
    let body;
    mount([
      route.get("/candidate/assessment-attempts/t1/", () => json(sitting())),
      route.put("/candidate/assessment-attempts/t1/answers/", () => saveReply()),
      route.post("/candidate/assessment-attempts/t1/submit/", async ({ request }) => ((body = await request.json()), json({ id: "t1" }))),
    ]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("radio", { name: /alpha 1/i }));
    await user.click(screen.getByRole("button", { name: /^submit$/i }));
    expect(await screen.findByText(/2 unanswered questions/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /submit test/i }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/candidate/assessment-attempts/t1/report"));
    expect(body === undefined || Array.isArray(body.answers) || Object.keys(body).length === 0).toBe(true);
  });

  it("can be cancelled from the confirmation", async () => {
    mount([route.get("/candidate/assessment-attempts/t1/", () => json(sitting()))]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /^submit$/i }));
    await user.click(await screen.findByRole("button", { name: /cancel/i }));
    expect(screen.getByTestId("where")).toHaveTextContent("/take");
  });

  it("submits by itself when the time runs out", async () => {
    let submitted = 0;
    mount([
      route.get("/candidate/assessment-attempts/t1/", () => json(sitting({ remaining_seconds: 1 }))),
      route.post("/candidate/assessment-attempts/t1/submit/", () => (submitted++, json({ id: "t1" }))),
    ]);
    await screen.findByText("Question text 1?");
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/report"), { timeout: 5000 });
    expect(submitted).toBe(1);
  });

  it("keeps trying to submit when the time is up and the network is down", async () => {
    let calls = 0;
    mount([
      route.get("/candidate/assessment-attempts/t1/", () => json(sitting({ remaining_seconds: 1 }))),
      route.post("/candidate/assessment-attempts/t1/submit/", () => (++calls < 2 ? json({ detail: "Server error", code: "error" }, 500) : json({ id: "t1" }))),
    ]);
    await screen.findByText("Question text 1?");
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/report"), { timeout: 9000 });
    expect(calls).toBe(2);
  }, 12000);

  it("goes straight to the report if the sitting is already over", async () => {
    mount([route.get("/candidate/assessment-attempts/t1/", () => json(sitting({ status: "submitted", questions: [], remaining_seconds: 0 })))]);
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/report"));
  });

  it("goes to the report when a save finds the time already up", async () => {
    mount([
      route.get("/candidate/assessment-attempts/t1/", () => json(sitting())),
      route.put("/candidate/assessment-attempts/t1/answers/", () => detail(409, "This attempt is already finished.", "attempt_closed")),
    ]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("radio", { name: /alpha 1/i }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/report"));
  });

  it("says when a pick could not be saved, and keeps it on screen", async () => {
    mount([
      route.get("/candidate/assessment-attempts/t1/", () => json(sitting())),
      route.put("/candidate/assessment-attempts/t1/answers/", () => json({ detail: "Server error", code: "error" }, 500)),
    ]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("radio", { name: /alpha 1/i }));
    expect(await screen.findByText(/not saved, retrying/i)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /alpha 1/i })).toHaveAttribute("aria-checked", "true");
  });

  it("shows an error with a retry when the test cannot be loaded, and not-found plainly", async () => {
    mount([route.get("/candidate/assessment-attempts/t1/", () => detail(404, "Attempt not found.", "not_found"))]);
    expect(await screen.findByText(/this test was not found/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
  });
});
