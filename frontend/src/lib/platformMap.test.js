import { describe, expect, it } from "vitest";
import {
  AI_SETTING_FIELDS,
  FLAG_TARGETS,
  actionConsequence,
  aiSettingsChanges,
  callsPerDay,
  healthProblems,
  usageTotals,
  alertSeverityLabel,
  eventTypeLabel,
  flagActionLabel,
  flagSourceLabel,
  flagStatusLabel,
  flagStatusTone,
  flagTargetLabel,
  isPlatformAdmin,
  mapActivityEvent,
  mapAlert,
  mapFlag,
  noteError,
  okLabel,
  percentText,
  reasonError,
  tokenProblems,
} from "./platformMap";

describe("platformMap: the flag enums", () => {
  it("lists exactly the server's seven targets", () => {
    expect(FLAG_TARGETS.map((t) => t.value)).toEqual(["user", "company", "job", "community", "community_post", "community_comment", "community_message"]);
    expect(flagTargetLabel("community_post")).toBe("Community post");
    expect(flagTargetLabel("community_comment")).toBe("Community comment");
    expect(flagTargetLabel("community_message")).toBe("Community chat message");
  });

  it("labels the four statuses and the three sources", () => {
    expect(flagStatusLabel("reviewing")).toBe("Reviewing");
    expect(flagStatusTone("open")).toBe("warning");
    expect(flagStatusTone("actioned")).toBe("success");
    expect(flagSourceLabel("reported")).toBe("Reported by a user");
    expect(flagSourceLabel("system")).toBe("Raised by the system");
  });

  it("shows nothing for 'no action taken'", () => {
    expect(flagActionLabel("none")).toBe("");
    expect(flagActionLabel("")).toBe("");
    expect(flagActionLabel("suspended_company")).toBe("Company suspended");
    expect(flagActionLabel("removed_comment")).toBe("Comment removed");
    expect(flagActionLabel("removed_message")).toBe("Chat message removed");
  });

  it("says in words what 'take action' will do, per target", () => {
    expect(actionConsequence("user")).toBe("suspend this user");
    expect(actionConsequence("company")).toBe("suspend this company");
    expect(actionConsequence("job")).toBe("close this job");
    expect(actionConsequence("community")).toBe("remove this community");
    expect(actionConsequence("community_post")).toBe("archive this post");
  });

  it("always requires a resolution note and a report reason", () => {
    expect(noteError("")).toBeTruthy();
    expect(noteError("   ")).toBeTruthy();
    expect(noteError("spam")).toBe("");
    expect(reasonError("")).toBeTruthy();
    expect(reasonError("abusive")).toBe("");
  });
});

describe("platformMap: health readings", () => {
  it("shows a reading the server could not take as an em dash, never as zero", () => {
    expect(percentText(null)).toBe("—");
    expect(percentText(undefined)).toBe("—");
    expect(percentText(0)).toBe("0%");
    expect(percentText(21.6)).toBe("22%");
  });

  it("says plainly whether a check passed", () => {
    expect(okLabel(true)).toBe("Working");
    expect(okLabel(false)).toBe("Unreachable");
  });

  it("labels alert severities", () => {
    expect(alertSeverityLabel("critical")).toBe("Critical");
    expect(alertSeverityLabel("info")).toBe("Information");
  });
});

describe("platformMap: AI settings", () => {
  const base = { provider: "fake", chat_model: "a", max_tokens: { cv_extract: 2000, new_feature: 500 }, temperature_questions: 0.7, timeout_seconds: 30 };

  it("never offers a field for an API key", () => {
    const keys = AI_SETTING_FIELDS.map((f) => f.key).join(" ");
    expect(keys).not.toMatch(/key|secret|token(?!s)/i);
  });

  it("sends only what changed, with numbers as numbers", () => {
    expect(aiSettingsChanges({ ...base, chat_model: "b" }, base)).toEqual({ chat_model: "b" });
    expect(aiSettingsChanges({ ...base, temperature_questions: "0.9" }, base)).toEqual({ temperature_questions: 0.9 });
    expect(aiSettingsChanges(base, base)).toEqual({});
  });

  it("clears a number instead of sending 0", () => {
    expect(aiSettingsChanges({ ...base, timeout_seconds: "" }, base)).toEqual({ timeout_seconds: null });
  });

  it("sends the token limits as one whole map, without blank fields", () => {
    expect(aiSettingsChanges({ ...base, max_tokens: { ...base.max_tokens, cv_explain: "900" } }, base)).toEqual({ max_tokens: { cv_extract: 2000, new_feature: 500, cv_explain: 900 } });
    expect(aiSettingsChanges({ ...base, max_tokens: { cv_extract: "", new_feature: 500 } }, base)).toEqual({ max_tokens: { new_feature: 500 } });
    expect(aiSettingsChanges({ ...base, max_tokens: { new_feature: "500", cv_extract: "2000", cv_review: "" } }, base)).toEqual({});
  });

  it("finds the token limits the server would refuse", () => {
    expect(tokenProblems({ a: 1, b: "8000", c: "" })).toEqual({});
    expect(Object.keys(tokenProblems({ a: 0, b: 8001, c: "1.5", d: 10 }))).toEqual(["a", "b", "c"]);
  });
});

describe("platformMap: mapping rows", () => {
  it("maps a flag, including who resolved it", () => {
    const flag = mapFlag({ id: "f1", target_type: "job", target_id: "j1", reason: "spam", source: "reported", status: "actioned", reported_by: "Sara", resolution_note: "closed it", action_taken: "closed_job", resolved_by: "Admin", created_at: "2026-01-01T00:00:00Z", resolved_at: "2026-01-02T00:00:00Z" });
    expect(flag).toMatchObject({ id: "f1", targetType: "job", status: "actioned", actionTaken: "closed_job", resolvedBy: "Admin" });
    expect(flag.resolvedAt).toBeGreaterThan(flag.createdAt);
  });

  it("maps an alert and an activity event", () => {
    expect(mapAlert({ id: "a1", kind: "worker.down", severity: "critical", message: "m", is_active: true })).toMatchObject({ id: "a1", isActive: true, severity: "critical" });
    const event = mapActivityEvent({ id: "e1", event_type: "company.approved", summary: "s", actor: { id: "u", full_name: "Admin" }, target_type: "company", target_id: "c0" });
    expect(event).toMatchObject({ id: "e1", eventType: "company.approved", targetType: "company" });
    expect(event.actor.name).toBe("Admin");
  });

  it("treats a system event with no actor as having none", () => {
    expect(mapActivityEvent({ id: "e1", event_type: "x", actor: null }).actor).toBeNull();
  });

  it("reads a dotted event type as a sentence", () => {
    expect(eventTypeLabel("company.approved")).toBe("Company approved");
    expect(eventTypeLabel("cv_extract")).toBe("CV extract");
    expect(eventTypeLabel("")).toBe("");
  });
});

describe("platformMap: access", () => {
  it("recognises only a platform admin", () => {
    expect(isPlatformAdmin({ role: "admin" })).toBe(true);
    expect(isPlatformAdmin({ role: "company" })).toBe(false);
    expect(isPlatformAdmin(null)).toBe(false);
  });
});

describe("platformMap: the AI usage report", () => {
  const rows = [
    { day: "2026-06-01", feature: "cv_extract", calls: 3, failures: 1, prompt_tokens: 100, completion_tokens: 50, average_latency_ms: 200 },
    { day: "2026-06-03", feature: "cv_extract", calls: 1, failures: 0, prompt_tokens: 10, completion_tokens: 5, average_latency_ms: 600 },
    { day: "2026-06-03", feature: "screening", calls: 6, failures: 0, prompt_tokens: 0, completion_tokens: 0, average_latency_ms: 100 },
  ];

  it("adds up each feature, the most used first, with an average weighted by calls", () => {
    const { all, features } = usageTotals(rows);
    expect(features.map((f) => f.feature)).toEqual(["screening", "cv_extract"]);
    expect(features[1]).toMatchObject({ calls: 4, failures: 1, tokens: 165, latency: 300 });
    expect(all).toMatchObject({ calls: 10, failures: 1, tokens: 165, latency: 180 });
    expect(usageTotals([]).all).toMatchObject({ calls: 0, latency: 0 });
  });

  it("gives every day of the range a point, the quiet ones too", () => {
    expect(callsPerDay(rows, "2026-06-01", "2026-06-04")).toEqual([
      { day: "2026-06-01", calls: 3 }, { day: "2026-06-02", calls: 0 }, { day: "2026-06-03", calls: 7 }, { day: "2026-06-04", calls: 0 },
    ]);
  });
});

describe("platformMap: system health", () => {
  const well = { database: { ok: true }, storage: { ok: true }, broker: { ok: true }, worker: { ok: true, last_heartbeat: new Date().toISOString() }, backup: { warning: "" } };

  it("names only what needs a look", () => {
    expect(healthProblems(well)).toEqual([]);
    expect(healthProblems({ ...well, broker: { ok: false, detail: "ConnectionError" }, worker: { ok: false, last_heartbeat: null }, backup: { warning: "No backup." } })).toEqual([
      "Message queue: Unreachable, ConnectionError", "Background worker: Unreachable, never seen", "No backup.",
    ]);
  });
});
