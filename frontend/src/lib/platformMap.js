// Platform admin panel (Module 13): backend data <-> the shapes the admin screens use.
// One place for the flag enums, what "take action" means per target, and the AI settings fields.

import { relativeTime } from "./candidateStats";
import { words } from "./interviewSessions";

/** What a flag can point at (`FlagTarget`). */
export const FLAG_TARGETS = [
  { value: "user", label: "User" },
  { value: "company", label: "Company" },
  { value: "job", label: "Job" },
  { value: "community", label: "Community" },
  { value: "community_post", label: "Community post" },
  { value: "community_comment", label: "Community comment" },
  { value: "community_message", label: "Community chat message" },
];
/** The activity log also names things a flag can't point at. */
const LOG_TARGETS = { jobposting: "Job", interviewsession: "Interview" };
export const flagTargetLabel = (v) => FLAG_TARGETS.find((t) => t.value === v)?.label ?? LOG_TARGETS[v] ?? words(v);

export const FLAG_SOURCES = {
  reported: "Reported by a user",
  admin: "Raised by a platform admin",
  system: "Raised by the system",
};
export const flagSourceLabel = (v) => FLAG_SOURCES[v] ?? v ?? "";

export const FLAG_STATUSES = {
  open: { label: "Open", tone: "warning" },
  reviewing: { label: "Reviewing", tone: "brand" },
  dismissed: { label: "Dismissed", tone: "neutral" },
  actioned: { label: "Actioned", tone: "success" },
};
export const FLAG_STATUS_FILTERS = ["open", "reviewing", "dismissed", "actioned"];
export const flagStatusLabel = (v) => FLAG_STATUSES[v]?.label ?? v ?? "";
export const flagStatusTone = (v) => FLAG_STATUSES[v]?.tone ?? "neutral";

/** What the server recorded it did (`FlagAction`). */
export const FLAG_ACTIONS = {
  none: "No action",
  suspended_user: "User suspended",
  suspended_company: "Company suspended",
  closed_job: "Job closed",
  removed_community: "Community removed",
  removed_post: "Post removed",
  removed_comment: "Comment removed",
  removed_message: "Chat message removed",
};
export const flagActionLabel = (v) => (v && v !== "none" ? FLAG_ACTIONS[v] ?? v : "");

/**
 * The server takes `action: "dismiss" | "act"` and works out the consequence from the flag's
 * target, reusing that object's own service. This is what "act" will do, so the dialog can say so.
 */
export const ACTION_CONSEQUENCE = {
  user: "suspend this user",
  company: "suspend this company",
  job: "close this job",
  community: "remove this community",
  community_post: "archive this post",
  community_comment: "remove this comment",
  community_message: "remove this chat message",
};
export const actionConsequence = (targetType) => ACTION_CONSEQUENCE[targetType] ?? "act on this target";

/** A note is always required to resolve a flag; the server answers 400 without one. */
export const NOTE_MAX = 1000;
export const noteError = (text) => (String(text || "").trim().length ? "" : "Write a resolution note.");
export const REASON_MAX = 1000;
export const reasonError = (text) => (String(text || "").trim().length ? "" : "Give a reason.");

export const ALERT_SEVERITIES = {
  info: { label: "Information", tone: "neutral" },
  warning: { label: "Warning", tone: "warning" },
  critical: { label: "Critical", tone: "danger" },
};
export const alertSeverityLabel = (v) => ALERT_SEVERITIES[v]?.label ?? v ?? "";
export const alertSeverityTone = (v) => ALERT_SEVERITIES[v]?.tone ?? "neutral";

/** The AI settings the server stores, in the groups the page shows. Keys are never among them: they live in the environment. */
export const AI_SETTING_GROUPS = [
  { title: "Models", hint: "A model outside the allowed list is refused by the server." },
  { title: "Answers", hint: "How freely a model answers and how long we wait." },
  { title: "Maximum tokens", hint: "The longest answer each feature may write, from 1 to 8,000 tokens. Leave a field blank to use the server's own number." },
  { title: "Interviews", hint: "The standard numbers for screening, technical and practice interviews." },
];
const SERVER_OWN = "The server's own choice"; // what a blank field means
export const AI_SETTING_FIELDS = [
  { group: "Models", key: "provider", label: "Provider", kind: "text", hint: "openai or fake" },
  { group: "Models", key: "chat_model", label: "Chat model", kind: "text", hint: SERVER_OWN },
  { group: "Models", key: "eval_model", label: "Evaluation model", kind: "text", hint: SERVER_OWN },
  { group: "Models", key: "embed_model", label: "Embedding model", kind: "text", hint: SERVER_OWN },
  { group: "Models", key: "stt_model", label: "Speech-to-text model", kind: "text", hint: SERVER_OWN },
  { group: "Models", key: "fallback_provider", label: "Fallback provider", kind: "text", hint: SERVER_OWN },
  { group: "Models", key: "fallback_chat_model", label: "Fallback chat model", kind: "text", hint: SERVER_OWN },
  { group: "Answers", key: "temperature_questions", label: "Temperature, questions", kind: "number", step: "0.1" },
  { group: "Answers", key: "temperature_evaluation", label: "Temperature, evaluation", kind: "number", step: "0.1" },
  { group: "Answers", key: "timeout_seconds", label: "Timeout, seconds", kind: "number" },
  { group: "Maximum tokens", key: "max_tokens", kind: "tokens" },
  { group: "Interviews", key: "screening_min_score", label: "Screening minimum score", kind: "number" },
  { group: "Interviews", key: "screening_questions", label: "Screening questions", kind: "number" },
  { group: "Interviews", key: "technical_questions", label: "Technical questions", kind: "number" },
  { group: "Interviews", key: "mock_questions", label: "Practice interview questions", kind: "number" },
];

/** Every feature that asks a model for text, by the name the server uses for it. */
export const AI_FEATURES = [
  ["cv_extract", "Reading a CV"],
  ["cv_review", "Reviewing a CV for a job"],
  ["cv_explain", "Explaining a CV score"],
  ["evaluation_report", "Final candidate report"],
  ["interview_answer_score_screening", "Scoring a screening answer"],
  ["interview_report_screening", "Screening interview report"],
  ["interview_answer_score_technical", "Scoring a technical answer"],
  ["interview_report_technical", "Technical interview report"],
  ["interview_answer_score_mock", "Scoring a practice answer"],
  ["interview_report_mock", "Practice interview feedback"],
  ["assessment_questions", "Writing assessment questions"],
  ["assessment_insights", "Assessment feedback"],
  ["coding_challenge", "Writing a coding challenge"],
  ["coding_insights", "Coding feedback"],
];
export const TOKEN_LIMIT = { min: 1, max: 8000 };

const blank = (value) => String(value ?? "").trim() === "";
/** `{feature: tokens}` as the server stores it: numbers only, and no entry for a blank field. */
const tokenMap = (value) => Object.fromEntries(Object.entries(value || {}).filter(([, n]) => !blank(n)).map(([feature, n]) => [feature, Number(n)]));
const sameMap = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((key) => a[key] === b[key]);

/** What is wrong with each token limit, by feature. Empty when all of them can be saved. */
export function tokenProblems(value) {
  const wrong = Object.entries(tokenMap(value)).filter(([, n]) => !Number.isInteger(n) || n < TOKEN_LIMIT.min || n > TOKEN_LIMIT.max);
  return Object.fromEntries(wrong.map(([feature]) => [feature, "Use a whole number from 1 to 8,000."]));
}

/** Only the fields that changed, with numbers sent as numbers. The token limits always go as one whole map. */
export function aiSettingsChanges(draft, base) {
  const changes = {};
  for (const field of AI_SETTING_FIELDS) {
    const next = draft[field.key];
    if (field.kind === "tokens") {
      const limits = tokenMap(next);
      if (!sameMap(limits, tokenMap(base[field.key]))) changes[field.key] = limits;
      continue;
    }
    if (String(next ?? "") === String(base[field.key] ?? "")) continue;
    changes[field.key] = field.kind !== "number" ? String(next ?? "").trim() : blank(next) ? null : Number(next);
  }
  return changes;
}

const time = (v) => (v ? Date.parse(v) || null : null);

export function mapFlag(f) {
  return {
    id: f.id,
    targetType: f.target_type,
    targetId: f.target_id,
    target: f.target || null,
    reason: f.reason || "",
    source: f.source,
    status: f.status,
    reportedBy: f.reported_by || "",
    resolutionNote: f.resolution_note || "",
    actionTaken: f.action_taken || "none",
    resolvedBy: f.resolved_by || "",
    createdAt: time(f.created_at),
    resolvedAt: time(f.resolved_at),
  };
}

export function mapAlert(a) {
  return {
    id: a.id,
    kind: a.kind,
    severity: a.severity,
    message: a.message || "",
    isActive: Boolean(a.is_active),
    createdAt: time(a.created_at),
    acknowledgedAt: time(a.acknowledged_at),
    resolvedAt: time(a.resolved_at),
  };
}

export function mapActivityEvent(e) {
  return {
    id: e.id,
    eventType: e.event_type,
    summary: e.summary || "",
    actor: e.actor ? { id: e.actor.id, name: e.actor.full_name } : null,
    companyId: e.company_id ?? null,
    targetType: e.target_type || "",
    targetId: e.target_id || null,
    metadata: e.metadata ?? null,
    createdAt: time(e.created_at),
  };
}

const DAY = 86400000;
/** One point per day of a report, days without a call included: [{ day, calls }]. A day still to come is left out. */
export function callsPerDay(rows, from, to) {
  const calls = {};
  for (const row of rows) calls[row.day] = (calls[row.day] || 0) + (row.calls || 0);
  const days = Object.keys(calls).sort();
  const first = Math.min(Date.parse(from) || Infinity, Date.parse(days[0]));
  const last = Math.max(Math.min(Date.parse(to) || Date.now(), Date.now()), Date.parse(days.at(-1)));
  const points = [];
  for (let t = first; t <= last; t += DAY) {
    const day = new Date(t).toISOString().slice(0, 10);
    points.push({ day, calls: calls[day] || 0 });
  }
  return points;
}

/** A report's rows (one per feature per day) added up: per feature, the most used first, and `all`. */
export function usageTotals(rows) {
  const add = (sum, row) => ({
    calls: sum.calls + (row.calls || 0),
    failures: sum.failures + (row.failures || 0),
    tokens: sum.tokens + (row.prompt_tokens || 0) + (row.completion_tokens || 0),
    time: sum.time + (row.average_latency_ms || 0) * (row.calls || 0),
  });
  const none = { calls: 0, failures: 0, tokens: 0, time: 0 };
  const close = ({ time, ...sum }) => ({ ...sum, latency: sum.calls ? Math.round(time / sum.calls) : 0 });
  const features = {};
  for (const row of rows) features[row.feature] = add(features[row.feature] || none, row);
  return {
    all: close(rows.reduce(add, none)),
    features: Object.entries(features).map(([feature, sum]) => ({ feature, ...close(sum) })).sort((a, b) => b.calls - a.calls),
  };
}

/** An event type like `company.approved` read as "Company approved". */
export function eventTypeLabel(value) {
  const text = String(value || "").replaceAll(".", " ").replaceAll("_", " ");
  return text ? (text.charAt(0).toUpperCase() + text.slice(1)).replace(/^Cv\b/, "CV") : "";
}

/** A psutil reading the server could not take comes back null; it is never shown as 0. */
export const percentText = (value) => (value === null || value === undefined ? "—" : `${Math.round(value)}%`);
export const okLabel = (ok) => (ok ? "Working" : "Unreachable");

/** Time the server sends as text, read as "3 hours ago". */
export const ago = (value) => relativeTime(Date.parse(value));

/** The server's checks of its own parts: [{ name, ok, text }]. */
export function healthChecks(h) {
  const seen = h.worker?.last_heartbeat ? `last seen ${ago(h.worker.last_heartbeat)}` : "never seen";
  return [
    ["Database", h.database, h.database?.detail],
    ["File storage", h.storage, h.storage?.detail],
    ["Message queue", h.broker, h.broker?.detail],
    ["Background worker", h.worker, seen],
  ].map(([name, part, detail]) => ({ name, ok: Boolean(part?.ok), text: [okLabel(part?.ok), detail].filter(Boolean).join(", ") }));
}

/** What needs a look now, in words. Empty when all is well. */
export const healthProblems = (h) => [
  ...healthChecks(h).filter((check) => !check.ok).map((check) => `${check.name}: ${check.text}`),
  ...(h.backup?.warning ? [h.backup.warning] : []),
];

const COUNT_LABELS = { candidate: "Candidates", company_admin: "Company admins", hr: "HR staff", admin: "Platform admins", mock: "Practice" };
/** The name of one count: a role, a status or a kind of interview, as the server spells it. */
export const countLabel = (key) => COUNT_LABELS[key] ?? words(key);

/** Only a platform admin ever reaches these screens; the server refuses everyone else. */
export const isPlatformAdmin = (user) => user?.role === "admin";
