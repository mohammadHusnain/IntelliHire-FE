import { describe, expect, it } from "vitest";
import {
  answeredCount, clampNumber, emptyForm, formatChange, formatClock, formatScore, formatTaken, generationMessage, paletteState, pendingItems,
  scoreTone, toPayload, validateForm,
} from "./assessments";

describe("formatClock", () => {
  it("counts down as minutes and seconds, then hours", () => {
    expect(formatClock(1500)).toBe("25:00");
    expect(formatClock(65)).toBe("1:05");
    expect(formatClock(9)).toBe("0:09");
    expect(formatClock(3725)).toBe("1:02:05");
  });
  it("is never negative or fractional", () => {
    expect(formatClock(-4)).toBe("0:00");
    expect(formatClock(59.9)).toBe("0:59");
    expect(formatClock(undefined)).toBe("0:00");
  });
});

describe("formatTaken", () => {
  it("reads as a duration", () => {
    expect(formatTaken(95)).toBe("1 min 35 s");
    expect(formatTaken(20)).toBe("20 s");
    expect(formatTaken(1200)).toBe("20 min");
    expect(formatTaken(3600)).toBe("1 h");
    expect(formatTaken(0)).toBe("0 s");
    expect(formatTaken(null)).toBe("0 s");
  });
});

describe("scores", () => {
  it("prints a percentage with at most one decimal", () => {
    expect(formatScore(75)).toBe("75%");
    expect(formatScore(66.67)).toBe("66.7%");
    expect(formatScore(0)).toBe("0%");
    expect(formatScore(null)).toBe("—");
    expect(formatScore(undefined)).toBe("—");
  });
  it("uses the same bands as the server for strong and weak", () => {
    expect(scoreTone(75)).toBe("success");
    expect(scoreTone(74.9)).toBe("warning");
    expect(scoreTone(50)).toBe("warning");
    expect(scoreTone(49.9)).toBe("danger");
    expect(scoreTone(null)).toBe("neutral");
  });
  it("says how a score moved", () => {
    expect(formatChange(12.5)).toBe("+12.5");
    expect(formatChange(-3)).toBe("-3");
    expect(formatChange(0)).toBe("no change");
    expect(formatChange(null)).toBe("");
  });
});

describe("the test screen helpers", () => {
  const questions = [{ id: "a" }, { id: "b" }, { id: "c" }];
  it("counts answered questions, and a cleared answer is not answered", () => {
    expect(answeredCount(questions, { a: 0, b: null, c: 3 })).toBe(2);
    expect(answeredCount(questions, {})).toBe(0);
    expect(answeredCount(questions, { a: 0 })).toBe(1);
  });
  it("labels the palette", () => {
    expect(paletteState(questions[0], { a: 1 }, true)).toBe("current");
    expect(paletteState(questions[0], { a: 1 }, false)).toBe("answered");
    expect(paletteState(questions[1], { a: 1 }, false)).toBe("open");
    expect(paletteState(questions[0], { a: 0 }, false)).toBe("answered"); // option A is a real answer
  });
  it("turns changed ids into the items to send, clearing as null", () => {
    expect(pendingItems(new Set(["a", "b"]), { a: 2, b: null })).toEqual([
      { question_id: "a", selected_index: 2 },
      { question_id: "b", selected_index: null },
    ]);
    expect(pendingItems(["c"], {})).toEqual([{ question_id: "c", selected_index: null }]);
    expect(pendingItems(new Set(), { a: 1 })).toEqual([]);
  });
});

describe("the form", () => {
  const good = { ...emptyForm(), title: "React test", job_role: "Frontend Developer", skills: ["React.js"] };
  it("starts with sensible defaults", () => {
    expect(emptyForm()).toMatchObject({ difficulty: "intermediate", question_count: 20, duration_minutes: 20, skills: [] });
  });
  it("accepts a complete form", () => {
    expect(validateForm(good)).toEqual({});
  });
  it("names every missing piece", () => {
    const errors = validateForm({ ...emptyForm(), title: "  ", job_role: "" });
    expect(Object.keys(errors).sort()).toEqual(["job_role", "skills", "title"]);
  });
  it("keeps the numbers inside the server's limits", () => {
    expect(validateForm({ ...good, question_count: 4 }).question_count).toBeTruthy();
    expect(validateForm({ ...good, question_count: 51 }).question_count).toBeTruthy();
    expect(validateForm({ ...good, question_count: 5 }).question_count).toBeUndefined();
    expect(validateForm({ ...good, question_count: 50 }).question_count).toBeUndefined();
    expect(validateForm({ ...good, duration_minutes: 4 }).duration_minutes).toBeTruthy();
    expect(validateForm({ ...good, duration_minutes: 181 }).duration_minutes).toBeTruthy();
    expect(validateForm({ ...good, question_count: "" }).question_count).toBeTruthy();
    expect(validateForm({ ...good, question_count: 12.5 }).question_count).toBeTruthy();
  });
  it("sends trimmed text and real numbers", () => {
    expect(toPayload({ ...good, title: "  React test ", question_count: "25", duration_minutes: "30", instructions: " hooks " })).toEqual({
      title: "React test", job_role: "Frontend Developer", job_description: "", skills: ["React.js"], difficulty: "intermediate",
      question_count: 25, duration_minutes: 30, instructions: "hooks",
    });
  });
  it("clamps a typed number but lets the box be emptied", () => {
    expect(clampNumber("", 5, 50)).toBe("");
    expect(clampNumber("200", 5, 50)).toBe(50);
    expect(clampNumber("1", 5, 50)).toBe(5);
    expect(clampNumber("22.6", 5, 50)).toBe(23);
    expect(clampNumber("abc", 5, 50)).toBe("");
  });
});

describe("generationMessage", () => {
  it("explains known failures and falls back for unknown ones", () => {
    expect(generationMessage("content_blocked")).toMatch(/refused/);
    expect(generationMessage("too_few_questions")).toMatch(/Not enough/);
    expect(generationMessage("something_new")).toMatch(/could not be written/);
    expect(generationMessage("")).toMatch(/could not be written/);
  });
});
