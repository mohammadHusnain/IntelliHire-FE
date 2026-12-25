import { describe, expect, it } from "vitest";
import { server } from "@/test/server";
import { detail, json, paged, route } from "@/test/fixtures";
import { setTokens } from "@/api/tokenStorage";
import { assessmentsApi as api } from "./assessmentsApi";

const signedIn = () => setTokens({ access: "a", refresh: "r" });

describe("assessmentsApi", () => {
  it("lists with the filters as query parameters and leaves empty ones out", async () => {
    signedIn();
    let url;
    server.use(route.get("/candidate/assessments/", ({ request }) => ((url = new URL(request.url)), paged([]))));
    await api.list({ status: "completed", q: "  react ", page: 2 });
    expect(url.searchParams.get("status")).toBe("completed");
    expect(url.searchParams.get("q")).toBe("react");
    expect(url.searchParams.get("page")).toBe("2");
    await api.list();
    expect(url.searchParams.has("status")).toBe(false);
    expect(url.searchParams.has("q")).toBe(false);
  });

  it("creates with the form and surfaces the server's limit errors with their data", async () => {
    signedIn();
    let body;
    server.use(route.post("/candidate/assessments/", async ({ request }) => ((body = await request.json()), json({ id: "a1", generation_status: "generating" }, 201))));
    expect(await api.create({ title: "T", skills: ["React.js"] })).toMatchObject({ id: "a1" });
    expect(body).toEqual({ title: "T", skills: ["React.js"] });

    server.use(route.post("/candidate/assessments/", () => json({ detail: "Another is being written.", code: "generation_in_progress", assessment_id: "a0" }, 409)));
    await expect(api.create({})).rejects.toMatchObject({ status: 409, code: "generation_in_progress" });

    // The client reports every 429 as "throttled"; screens tell the daily limit apart by the status.
    server.use(route.post("/candidate/assessments/", () => json({ detail: "Limit.", code: "daily_limit", resets_at: "2026-12-04T00:00:00Z" }, 429)));
    await expect(api.create({})).rejects.toMatchObject({ status: 429 });
  });

  it("starts a sitting, reads it, and saves picks with PUT", async () => {
    signedIn();
    let saved;
    server.use(
      route.post("/candidate/assessments/a1/attempts/", () => json({ id: "t1", status: "in_progress", remaining_seconds: 1200, questions: [] }, 201)),
      route.get("/candidate/assessment-attempts/t1/", () => json({ id: "t1", status: "in_progress", answers: { q1: 2 } })),
      route.put("/candidate/assessment-attempts/t1/answers/", async ({ request }) => ((saved = await request.json()), json({ saved: 1, remaining_seconds: 1190 }))),
    );
    expect(await api.start("a1")).toMatchObject({ id: "t1", remaining_seconds: 1200 });
    expect(await api.attempt("t1")).toMatchObject({ answers: { q1: 2 } });
    await api.saveAnswers("t1", [{ question_id: "q1", selected_index: 3 }]);
    expect(saved).toEqual({ answers: [{ question_id: "q1", selected_index: 3 }] });
  });

  it("reports that a sitting is over as attempt_closed", async () => {
    signedIn();
    server.use(route.put("/candidate/assessment-attempts/t1/answers/", () => detail(409, "This attempt is already finished.", "attempt_closed")));
    await expect(api.saveAnswers("t1", [{ question_id: "q", selected_index: 0 }])).rejects.toMatchObject({ status: 409, code: "attempt_closed" });
  });

  it("submits with the unsaved picks, or with an empty body when there are none", async () => {
    signedIn();
    const bodies = [];
    server.use(route.post("/candidate/assessment-attempts/t1/submit/", async ({ request }) => (bodies.push(await request.json()), json({ id: "t1" }))));
    await api.submit("t1", [{ question_id: "q1", selected_index: 1 }]);
    await api.submit("t1", []);
    await api.submit("t1");
    expect(bodies).toEqual([{ answers: [{ question_id: "q1", selected_index: 1 }] }, {}, {}]);
  });

  it("reads the report and asks for the advice again", async () => {
    signedIn();
    server.use(
      route.get("/candidate/assessment-attempts/t1/report/", () => json({ id: "t1", summary: { percentage: 75 } })),
      route.post("/candidate/assessment-attempts/t1/insights/retry/", () => json({ insights_status: "generating" }, 202)),
    );
    expect(await api.report("t1")).toMatchObject({ summary: { percentage: 75 } });
    expect(await api.retryInsights("t1")).toMatchObject({ insights_status: "generating" });
  });

  it("reads the attempts of one assessment, all attempts, progress, and deletes", async () => {
    signedIn();
    let all;
    server.use(
      route.get("/candidate/assessments/a1/attempts/", () => json([{ number: 1 }])),
      route.get("/candidate/assessment-attempts/", ({ request }) => ((all = new URL(request.url)), paged([]))),
      route.get("/candidate/assessments/progress/", () => json({ attempts: 0 })),
      route.delete("/candidate/assessments/a1/", () => new Response(null, { status: 204 })),
    );
    expect(await api.attemptsOf("a1")).toEqual([{ number: 1 }]);
    await api.attempts({ assessment: "a1" });
    expect(all.searchParams.get("assessment")).toBe("a1");
    expect(await api.progress()).toEqual({ attempts: 0 });
    await api.remove("a1");
  });

  it("escapes ids in the path", async () => {
    signedIn();
    let path;
    server.use(route.get("/candidate/assessments/:id/", ({ request }) => ((path = new URL(request.url).pathname), json({}))));
    await api.get("a b");
    expect(path).toBe("/api/candidate/assessments/a%20b/");
  });
});
