import { describe, expect, it } from "vitest";
import { server } from "@/test/server";
import { json, paged, route } from "@/test/fixtures";
import { setTokens } from "@/api/tokenStorage";
import { codingApi as api } from "./codingApi";

const signedIn = () => setTokens({ access: "a", refresh: "r" });

describe("codingApi", () => {
  it("lists with the filters as query parameters and leaves empty ones out", async () => {
    signedIn();
    let url;
    server.use(route.get("/candidate/coding/challenges/", ({ request }) => ((url = new URL(request.url)), paged([]))));
    await api.list({ status: "completed", language: "java", q: "  graphs ", page: 2 });
    expect(url.searchParams.get("status")).toBe("completed");
    expect(url.searchParams.get("language")).toBe("java");
    expect(url.searchParams.get("q")).toBe("graphs");
    expect(url.searchParams.get("page")).toBe("2");
    await api.list();
    expect(url.searchParams.has("status")).toBe(false);
    expect(url.searchParams.has("language")).toBe(false);
    expect(url.searchParams.has("q")).toBe(false);
  });

  it("creates with the form and surfaces the limit errors with their data", async () => {
    signedIn();
    let body;
    server.use(route.post("/candidate/coding/challenges/", async ({ request }) => ((body = await request.json()), json({ id: "c1", generation_status: "generating" }, 201))));
    expect(await api.create({ language: "python", difficulty: "beginner" })).toMatchObject({ id: "c1" });
    expect(body).toEqual({ language: "python", difficulty: "beginner" });

    server.use(route.post("/candidate/coding/challenges/", () => json({ detail: "Another is being written.", code: "generation_in_progress", challenge_id: "c0" }, 409)));
    await expect(api.create({})).rejects.toMatchObject({ status: 409, code: "generation_in_progress" });

    server.use(route.post("/candidate/coding/challenges/", () => json({ detail: "Limit.", code: "daily_limit" }, 429)));
    await expect(api.create({})).rejects.toMatchObject({ status: 429 });
  });

  it("reads, deletes and regenerates a challenge", async () => {
    signedIn();
    const seen = [];
    server.use(
      route.get("/candidate/coding/challenges/c1/", () => (seen.push("get"), json({ id: "c1" }))),
      route.delete("/candidate/coding/challenges/c1/", () => (seen.push("delete"), new Response(null, { status: 204 }))),
      route.post("/candidate/coding/challenges/c1/regenerate/", () => (seen.push("regenerate"), json({ id: "c1" }, 202))),
    );
    await api.get("c1");
    await api.remove("c1");
    await api.regenerate("c1");
    expect(seen).toEqual(["get", "delete", "regenerate"]);
  });

  it("starts a sitting, saves code with PUT and reads the sitting back", async () => {
    signedIn();
    let saved;
    server.use(
      route.post("/candidate/coding/challenges/c1/attempts/", () => json({ id: "t1", status: "in_progress", remaining_seconds: 900 }, 201)),
      route.get("/candidate/coding/attempts/t1/", () => json({ id: "t1", code: "print(1)" })),
      route.put("/candidate/coding/attempts/t1/code/", async ({ request }) => ((saved = await request.json()), json({ saved: true }))),
    );
    expect(await api.start("c1")).toMatchObject({ id: "t1", remaining_seconds: 900 });
    expect(await api.attempt("t1")).toMatchObject({ code: "print(1)" });
    await api.saveCode("t1", "print(2)");
    expect(saved).toEqual({ code: "print(2)" });
  });

  it("runs on the visible tests (no stdin) or on custom input (stdin, even when empty)", async () => {
    signedIn();
    const bodies = [];
    server.use(route.post("/candidate/coding/attempts/t1/run/", async ({ request }) => (bodies.push(await request.json()), json({ kind: "tests", runs_left: 59 }))));
    await api.run("t1", "code");
    await api.run("t1", "code", "3\n");
    await api.run("t1", "code", "");
    expect(bodies).toEqual([{ code: "code" }, { code: "code", stdin: "3\n" }, { code: "code", stdin: "" }]);
  });

  it("reports a closed sitting and a missing sandbox with their codes", async () => {
    signedIn();
    server.use(route.post("/candidate/coding/attempts/t1/run/", () => json({ detail: "Time is up.", code: "attempt_closed" }, 409)));
    await expect(api.run("t1", "x")).rejects.toMatchObject({ status: 409, code: "attempt_closed" });
    server.use(route.post("/candidate/coding/attempts/t1/run/", () => json({ detail: "No sandbox.", code: "execution_unavailable" }, 503)));
    await expect(api.run("t1", "x")).rejects.toMatchObject({ status: 503, code: "execution_unavailable" });
  });

  it("submits with or without the final code, and reads the report and retries", async () => {
    signedIn();
    const bodies = [];
    const seen = [];
    server.use(
      route.post("/candidate/coding/attempts/t1/submit/", async ({ request }) => (bodies.push(await request.json()), json({ id: "t1" }))),
      route.get("/candidate/coding/attempts/t1/report/", () => json({ id: "t1", grading_status: "graded" })),
      route.post("/candidate/coding/attempts/t1/grading/retry/", () => (seen.push("grading"), json({ id: "t1" }, 202))),
      route.post("/candidate/coding/attempts/t1/insights/retry/", () => (seen.push("insights"), json({ id: "t1" }, 202))),
    );
    await api.submit("t1");
    await api.submit("t1", "final");
    expect(bodies).toEqual([{}, { code: "final" }]);
    expect(await api.report("t1")).toMatchObject({ grading_status: "graded" });
    await api.retryGrading("t1");
    await api.retryInsights("t1");
    expect(seen).toEqual(["grading", "insights"]);
  });

  it("reads languages, progress and the attempt history", async () => {
    signedIn();
    let url;
    server.use(
      route.get("/candidate/coding/languages/", () => json({ execution_ready: true, languages: [] })),
      route.get("/candidate/coding/progress/", () => json({ attempts: 0 })),
      route.get("/candidate/coding/attempts/", ({ request }) => ((url = new URL(request.url)), paged([]))),
      route.get("/candidate/coding/challenges/c1/attempts/", () => json([])),
    );
    expect(await api.languages()).toMatchObject({ execution_ready: true });
    expect(await api.progress()).toMatchObject({ attempts: 0 });
    await api.attempts({ challenge: "c1", language: "sql" });
    expect(url.searchParams.get("challenge")).toBe("c1");
    expect(url.searchParams.get("language")).toBe("sql");
    expect(await api.attemptsOf("c1")).toEqual([]);
  });
});
