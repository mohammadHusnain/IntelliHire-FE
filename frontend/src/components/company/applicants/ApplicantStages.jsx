import { Card, StageStrip } from "@/components/app/primitives";
import { statusLabel } from "@/lib/applicationMap";
import { cvLabel, scoreText } from "@/lib/cvMap";
import { OPEN_SESSIONS, words } from "@/lib/interviewSessions";

const SAID = { invited: "Link sent", in_progress: "Under way", interrupted: "Interrupted", completed: "Being scored", evaluating: "Being scored", incomplete: "Not finished", evaluation_failed: "Scoring failed", expired: "Link expired", cancelled: "Link withdrawn" };
const DECIDED = ["selected", "rejected"];

/** What a stage shows: its score, or in words where it stands. `none`: nothing was sent yet. */
function interview(sessions, kind, none) {
  if (!sessions.data) return { note: sessions.status === "error" ? "Couldn't load" : "Loading" };
  const mine = sessions.data.filter((s) => s.kind === kind);
  const session = mine.find((s) => s.status === "evaluated") || mine[0];
  if (!session) return { note: none };
  if (session.overall_score != null) return { value: scoreText(session.overall_score), note: session.recommendation ? words(session.recommendation) : "" };
  return { note: SAID[session.status] || words(session.status), waiting: OPEN_SESSIONS.includes(session.status) };
}

/** The four steps to a decision with the result of each; a click goes to the evidence below. */
export default function ApplicantStages({ status, analysis, sessions }) {
  const match = analysis.data?.match;
  const cv = match
    ? { value: scoreText(match.score), note: analysis.data.cv_label ? cvLabel(analysis.data.cv_label) : "" }
    : { note: analysis.data ? "Not scored" : analysis.status === "loading" ? "Loading" : analysis.error?.code === "not_analysed" || analysis.error?.status === 404 ? "Not analysed" : "Couldn't load" };
  const decided = DECIDED.includes(status);
  const steps = [
    { key: "cv", label: "CV", href: "#cv", ...cv },
    { key: "screening", label: "Screening", href: "#screening", ...interview(sessions, "screening", "Not invited") },
    { key: "technical", label: "Technical", href: "#technical", ...interview(sessions, "technical", "Not sent") },
    { key: "decision", label: "Decision", value: decided ? statusLabel(status) : undefined, note: decided ? "" : "Not made yet" },
  ];
  const next = decided ? -1 : steps.findIndex((s) => s.value == null);
  return (
    <Card className="p-5 sm:p-6">
      <StageStrip stages={steps.map((s, i) => ({ ...s, state: s.value != null ? "done" : i === next ? "current" : decided ? "skipped" : "waiting" }))} />
    </Card>
  );
}
