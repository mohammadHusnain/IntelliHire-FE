// Small pure helpers for the coding challenge screens (Module 15), kept apart from the components so they can be tested alone.
import { formatClock, formatScore, formatTaken, scoreTone } from "./assessments";

export { formatClock, formatScore, formatTaken };

/** The badge tone for a percentage (the same bands as the assessments). */
export const scoreToneFor = scoreTone;

export const LANGUAGES = [
  { value: "python", label: "Python" },
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "java", label: "Java" },
  { value: "cpp", label: "C++" },
  { value: "sql", label: "SQL" },
];
export const DIFFICULTIES = [
  { value: "beginner", label: "Beginner", hint: "One simple idea" },
  { value: "intermediate", label: "Intermediate", hint: "A standard interview problem" },
  { value: "advanced", label: "Advanced", hint: "Needs an efficient approach" },
];
export const KINDS = [
  { value: "mixed", label: "Surprise me" },
  { value: "algorithm", label: "Algorithm" },
  { value: "data_structures", label: "Data structures" },
  { value: "logic", label: "Logic puzzle" },
  { value: "debugging", label: "Debugging" },
  { value: "practical", label: "Practical scenario" },
  { value: "database", label: "Database query" },
];
export const DURATIONS = [5, 10, 15, 20];
export const LIMITS = { topic: 120, notes: 500, minMinutes: 5, maxMinutes: 60 };

export const languageLabel = (value) => LANGUAGES.find((l) => l.value === value)?.label || value || "—";
export const difficultyLabel = (value) => DIFFICULTIES.find((d) => d.value === value)?.label || value || "—";
export const kindLabel = (value) => KINDS.find((k) => k.value === value)?.label || value || "—";

/** The kinds that make sense for a language: SQL is always a database problem, the others never are. */
export const kindsFor = (language) => (language === "sql" ? KINDS.filter((k) => k.value === "database") : KINDS.filter((k) => k.value !== "database"));

export const STATUS_LABEL = { generating: "Writing problem", failed: "Failed", not_started: "Not started", in_progress: "In progress", completed: "Completed" };
export const STATUS_TONE = { generating: "warning", failed: "danger", not_started: "neutral", in_progress: "brand", completed: "success" };

/** The verdict of one test as words and a badge tone. */
export const CASE_LABEL = {
  passed: "Passed", failed: "Wrong output", error: "Runtime error", timeout: "Time limit exceeded", memory: "Memory limit exceeded", compile_error: "Did not compile",
};
export const caseTone = (status) => (status === "passed" ? "success" : "danger");

export const RATING_LABEL = { fast: "Fast", acceptable: "Acceptable", slow: "Slow", too_slow: "Too slow" };
export const ratingTone = (rating) => (rating === "fast" ? "success" : rating === "acceptable" ? "warning" : "danger");

export const QUALITY_LABEL = { excellent: "Excellent", good: "Good", fair: "Fair", needs_work: "Needs work" };
export const qualityTone = (rating) => (rating === "excellent" || rating === "good" ? "success" : rating === "fair" ? "warning" : "danger");

const GENERATION_MESSAGES = {
  ai_unavailable: "The AI service is busy right now. Try again in a moment.",
  ai_not_configured: "The AI service is not set up yet.",
  content_blocked: "The request was refused. Rephrase the topic or notes and try again.",
  invalid_problem: "A good problem with reliable tests could not be written this time. Try again.",
  generation_timeout: "Writing the problem took too long. Try again.",
  generation_error: "Something went wrong while writing the problem. Try again.",
  local_execution_disabled: "Running code is switched off on this server, so challenges cannot be checked yet.",
  execution_not_configured: "No code execution service is set up yet, so challenges cannot be checked.",
  execution_unavailable: "The code execution service is not reachable right now. Try again in a moment.",
  execution_error: "The code execution service reported an error. Try again in a moment.",
  language_unavailable: "That language cannot be run on this server right now. Pick another language.",
};
export const generationMessage = (code) => GENERATION_MESSAGES[code] || "The problem could not be written. Try again.";

const RUN_MESSAGES = {
  attempt_closed: "The time is up, so your solution was submitted.",
  run_limit: "You have used all your test runs for this sitting. You can still submit.",
  execution_unavailable: "Code cannot be run right now. Your code is saved; try again in a moment.",
  language_unavailable: "That language cannot be run on this server right now.",
  local_execution_disabled: "Running code is switched off on this server.",
  execution_not_configured: "No code execution service is set up yet.",
  execution_error: "The code execution service reported an error. Try again in a moment.",
};
export const runMessage = (error) => RUN_MESSAGES[error?.code] || error?.message || "The code could not be run.";

const GRADING_MESSAGES = {
  grading_timeout: "Running the tests took too long.",
  execution_unavailable: "The code execution service was not reachable.",
  language_unavailable: "That language could not be run.",
  grading_error: "Something went wrong while running the tests.",
};
export const gradingMessage = (code) => GRADING_MESSAGES[code] || "The tests could not be run.";

/** The form's problems by field; an empty object means it can be sent. */
export function validateForm(form) {
  const errors = {};
  if (!form.language) errors.language = "Choose a language.";
  const minutes = Number(form.duration_minutes);
  if (!Number.isInteger(minutes) || minutes < LIMITS.minMinutes || minutes > LIMITS.maxMinutes) errors.duration_minutes = `Choose ${LIMITS.minMinutes} to ${LIMITS.maxMinutes} minutes.`;
  return errors;
}

export const emptyForm = () => ({ language: "python", difficulty: "intermediate", kind: "mixed", topic: "", notes: "", duration_minutes: 15 });

/** Changing the language may make the chosen kind impossible (SQL is always database): keep the form valid. */
export function withLanguage(form, language) {
  const allowed = kindsFor(language).map((k) => k.value);
  return { ...form, language, kind: allowed.includes(form.kind) ? form.kind : language === "sql" ? "database" : "mixed" };
}

export function toPayload(form) {
  return {
    language: form.language, difficulty: form.difficulty, kind: form.language === "sql" ? "database" : form.kind, topic: form.topic.trim(),
    notes: form.notes.trim(), duration_minutes: Number(form.duration_minutes),
  };
}

/** What to call a challenge before its title exists. */
export const challengeTitle = (c) => c.title || `${languageLabel(c.language)} · ${difficultyLabel(c.difficulty)} challenge`;

/** "12 ms", "1.2 s". */
export function formatMs(ms) {
  const n = Math.max(0, Math.round(Number(ms) || 0));
  return n < 1000 ? `${n} ms` : `${Math.round(n / 100) / 10} s`;
}

/** "340 KB", "12.5 MB"; null (not reported) -> "—". */
export function formatMemory(kb) {
  if (kb == null) return "—";
  return kb < 1024 ? `${kb} KB` : `${Math.round((kb / 1024) * 10) / 10} MB`;
}

/** The text of the run summary line: "2 of 2 visible tests passed". */
export function runSummary(run) {
  if (!run) return "";
  if (run.kind === "custom") return run.custom.status === "ok" ? "Ran on your input" : CASE_LABEL[run.custom.status === "runtime_error" ? "error" : run.custom.status] || "Could not run";
  if (run.outcome === "compile_error") return "Did not compile";
  return `${run.passed} of ${run.total} visible test${run.total === 1 ? "" : "s"} passed`;
}
