// Small pure helpers for the assessment screens, kept apart from the components so they can be tested on their own.

export const DIFFICULTIES = [
  { value: "beginner", label: "Beginner", hint: "Core concepts and common usage" },
  { value: "intermediate", label: "Intermediate", hint: "Practical, real-project knowledge" },
  { value: "advanced", label: "Advanced", hint: "Depth, trade-offs and edge cases" },
  { value: "mixed", label: "Mixed", hint: "A blend of all three levels" },
];
export const QUESTION_COUNTS = [10, 20, 30, 50];
export const DURATIONS = [10, 20, 30, 60];
export const LIMITS = { title: 150, role: 120, description: 5000, instructions: 1000, skills: 15, skill: 40, minQuestions: 5, maxQuestions: 50, minMinutes: 5, maxMinutes: 180 };
export const SKILL_SUGGESTIONS = ["React.js", "JavaScript", "TypeScript", "HTML", "CSS", "Node.js", "Python", "Django", "SQL", "Java", "Spring Boot", "AWS", "Docker", "Git"];

export const difficultyLabel = (value) => DIFFICULTIES.find((d) => d.value === value)?.label || value || "—";

/** 1500 -> "25:00", 65 -> "1:05", 3725 -> "1:02:05". Never negative. */
export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** 95 -> "1 min 35 s", 3600 -> "1 h", 20 -> "20 s". For a time taken, not a clock. */
export function formatTaken(totalSeconds) {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const parts = [];
  if (h) parts.push(`${h} h`);
  if (m) parts.push(`${m} min`);
  if (sec && !h) parts.push(`${sec} s`);
  return parts.join(" ") || "0 s";
}

/** A score as it is printed: 75 -> "75%", 66.67 -> "66.7%", null -> "—". */
export function formatScore(value) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  const n = Math.round(Number(value) * 10) / 10;
  return `${n}%`;
}

/** The badge tone for a percentage: strong, middling or weak (the same bands the server uses for strengths and weaknesses). */
export function scoreTone(value) {
  if (value == null) return "neutral";
  return value >= 75 ? "success" : value >= 50 ? "warning" : "danger";
}

export const STATUS_LABEL = { generating: "Writing questions", failed: "Failed", not_started: "Not started", in_progress: "In progress", completed: "Completed" };
export const STATUS_TONE = { generating: "warning", failed: "danger", not_started: "neutral", in_progress: "brand", completed: "success" };

const GENERATION_MESSAGES = {
  ai_unavailable: "The AI service is busy right now. Try again in a moment.",
  ai_not_configured: "The AI service is not set up yet.",
  content_blocked: "The request was refused. Rephrase the job description or instructions and try again.",
  too_few_questions: "Not enough good questions could be written. Try again, or simplify the topics.",
  generation_timeout: "Writing the questions took too long. Try again.",
  generation_error: "Something went wrong while writing the questions. Try again.",
};
export const generationMessage = (code) => GENERATION_MESSAGES[code] || "The questions could not be written. Try again.";

/** How many of a sitting's questions have a pick, given the `answers` map ({questionId: index|null}). */
export function answeredCount(questions, answers) {
  return questions.reduce((n, q) => n + (answers[q.id] != null ? 1 : 0), 0);
}

/** "Answered", "Current" or "Open" for the question palette. */
export function paletteState(question, answers, isCurrent) {
  if (isCurrent) return "current";
  return answers[question.id] != null ? "answered" : "open";
}

/** A user-typed number kept inside its limits; blank stays blank so the field can be emptied while typing. */
export function clampNumber(raw, min, max) {
  if (raw === "" || raw == null) return "";
  const n = Math.round(Number(raw));
  if (Number.isNaN(n)) return "";
  return Math.min(max, Math.max(min, n));
}

/** The problems with the create form, by field; an empty object means it can be sent. */
export function validateForm(form) {
  const errors = {};
  if (!form.title.trim()) errors.title = "Give the assessment a title.";
  if (!form.job_role.trim()) errors.job_role = "Enter the job role.";
  if (!form.skills.length) errors.skills = "Add at least one technology or skill.";
  const count = Number(form.question_count);
  if (!Number.isInteger(count) || count < LIMITS.minQuestions || count > LIMITS.maxQuestions) errors.question_count = `Choose ${LIMITS.minQuestions} to ${LIMITS.maxQuestions} questions.`;
  const minutes = Number(form.duration_minutes);
  if (!Number.isInteger(minutes) || minutes < LIMITS.minMinutes || minutes > LIMITS.maxMinutes) errors.duration_minutes = `Choose ${LIMITS.minMinutes} to ${LIMITS.maxMinutes} minutes.`;
  return errors;
}

export const emptyForm = () => ({
  title: "", job_role: "", job_description: "", skills: [], difficulty: "intermediate", question_count: 20, duration_minutes: 20, instructions: "",
});

/** The body to send: text trimmed, numbers as numbers. */
export function toPayload(form) {
  return {
    title: form.title.trim(), job_role: form.job_role.trim(), job_description: form.job_description.trim(), skills: form.skills,
    difficulty: form.difficulty, question_count: Number(form.question_count), duration_minutes: Number(form.duration_minutes), instructions: form.instructions.trim(),
  };
}

/** Points moved since last time as text: 12.5 -> "+12.5", -3 -> "-3", 0 -> "no change", null -> "". */
export function formatChange(value) {
  if (value == null) return "";
  if (value === 0) return "no change";
  const n = Math.round(Math.abs(value) * 10) / 10;
  return `${value > 0 ? "+" : "-"}${n}`;
}

/** The answers still to send, as the API wants them, from the set of changed question ids. */
export function pendingItems(dirty, answers) {
  return [...dirty].map((id) => ({ question_id: id, selected_index: answers[id] ?? null }));
}

export const OPTION_LETTERS = ["A", "B", "C", "D"];
