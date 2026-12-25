import { describe, expect, it } from "vitest";
import {
  caseTone, challengeTitle, emptyForm, formatMemory, formatMs, generationMessage, gradingMessage, kindsFor, languageLabel, ratingTone, runMessage, runSummary,
  toPayload, validateForm, withLanguage,
} from "./coding";

describe("coding form", () => {
  it("starts valid on Python, intermediate, 15 minutes", () => {
    expect(emptyForm()).toMatchObject({ language: "python", difficulty: "intermediate", kind: "mixed", duration_minutes: 15 });
    expect(validateForm(emptyForm())).toEqual({});
  });

  it("rejects a missing language and a time outside the allowed range", () => {
    expect(validateForm({ ...emptyForm(), language: "" }).language).toBeTruthy();
    expect(validateForm({ ...emptyForm(), duration_minutes: 4 }).duration_minutes).toMatch(/5 to 60/);
    expect(validateForm({ ...emptyForm(), duration_minutes: 61 }).duration_minutes).toBeTruthy();
    expect(validateForm({ ...emptyForm(), duration_minutes: "12.5" }).duration_minutes).toBeTruthy();
    expect(validateForm({ ...emptyForm(), duration_minutes: "30" })).toEqual({});
  });

  it("offers database problems only for SQL", () => {
    expect(kindsFor("sql").map((k) => k.value)).toEqual(["database"]);
    expect(kindsFor("python").map((k) => k.value)).not.toContain("database");
  });

  it("keeps the kind valid when the language changes", () => {
    expect(withLanguage({ ...emptyForm(), kind: "algorithm" }, "sql")).toMatchObject({ language: "sql", kind: "database" });
    expect(withLanguage({ ...emptyForm(), language: "sql", kind: "database" }, "java")).toMatchObject({ language: "java", kind: "mixed" });
    expect(withLanguage({ ...emptyForm(), kind: "logic" }, "cpp")).toMatchObject({ language: "cpp", kind: "logic" });
  });

  it("builds the payload: trimmed text, a number of minutes, and database for SQL", () => {
    expect(toPayload({ ...emptyForm(), topic: "  recursion ", notes: " no maths ", duration_minutes: "20" })).toEqual({
      language: "python", difficulty: "intermediate", kind: "mixed", topic: "recursion", notes: "no maths", duration_minutes: 20,
    });
    expect(toPayload({ ...emptyForm(), language: "sql", kind: "algorithm" }).kind).toBe("database");
  });
});

describe("coding labels and messages", () => {
  it("names languages, falling back to the raw value", () => {
    expect(languageLabel("cpp")).toBe("C++");
    expect(languageLabel("cobol")).toBe("cobol");
    expect(languageLabel("")).toBe("—");
  });

  it("titles a challenge that has no title yet", () => {
    expect(challengeTitle({ title: "Two Sum" })).toBe("Two Sum");
    expect(challengeTitle({ title: "", language: "java", difficulty: "advanced" })).toBe("Java · Advanced challenge");
  });

  it("turns server codes into sentences, and never shows a raw code", () => {
    expect(generationMessage("ai_unavailable")).toMatch(/busy/i);
    expect(generationMessage("local_execution_disabled")).toMatch(/switched off/i);
    expect(generationMessage("something_new")).toMatch(/try again/i);
    expect(runMessage({ code: "run_limit" })).toMatch(/all your test runs/i);
    expect(runMessage({ code: "weird", message: "Server said no." })).toBe("Server said no.");
    expect(runMessage(undefined)).toMatch(/could not be run/i);
    expect(gradingMessage("grading_timeout")).toMatch(/too long/i);
    expect(gradingMessage("zzz")).toMatch(/could not be run/i);
  });

  it("colours verdicts: only a pass is green, only fast and acceptable are not red", () => {
    expect(caseTone("passed")).toBe("success");
    for (const bad of ["failed", "error", "timeout", "memory", "compile_error"]) expect(caseTone(bad)).toBe("danger");
    expect(ratingTone("fast")).toBe("success");
    expect(ratingTone("acceptable")).toBe("warning");
    expect(ratingTone("slow")).toBe("danger");
    expect(ratingTone("too_slow")).toBe("danger");
  });
});

describe("coding numbers", () => {
  it("formats time as milliseconds, then seconds", () => {
    expect(formatMs(0)).toBe("0 ms");
    expect(formatMs(12.4)).toBe("12 ms");
    expect(formatMs(999)).toBe("999 ms");
    expect(formatMs(1250)).toBe("1.3 s");
    expect(formatMs(-5)).toBe("0 ms");
    expect(formatMs(undefined)).toBe("0 ms");
  });

  it("formats memory in KB or MB, and a dash when it was not reported", () => {
    expect(formatMemory(null)).toBe("—");
    expect(formatMemory(undefined)).toBe("—");
    expect(formatMemory(340)).toBe("340 KB");
    expect(formatMemory(12800)).toBe("12.5 MB");
  });

  it("summarises a run in words", () => {
    expect(runSummary(null)).toBe("");
    expect(runSummary({ kind: "tests", outcome: "passed", passed: 2, total: 2 })).toBe("2 of 2 visible tests passed");
    expect(runSummary({ kind: "tests", outcome: "failed", passed: 1, total: 1 })).toBe("1 of 1 visible test passed");
    expect(runSummary({ kind: "tests", outcome: "compile_error", passed: 0, total: 3 })).toBe("Did not compile");
    expect(runSummary({ kind: "custom", custom: { status: "ok" } })).toBe("Ran on your input");
    expect(runSummary({ kind: "custom", custom: { status: "timeout" } })).toBe("Time limit exceeded");
    expect(runSummary({ kind: "custom", custom: { status: "runtime_error" } })).toBe("Runtime error");
  });
});
