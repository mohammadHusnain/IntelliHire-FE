// The one thing a candidate should do next, chosen from what the dashboard has already loaded.
import { metricLabel } from "./interviewMetrics";
import { formatDate, relativeTime } from "./candidateStats";

// What to work on, by the weakest area of the practice interviews.
const FOCUS_TIPS = {
  linguistic_ability: "Speak in short, complete sentences and slow down: clarity beats speed in a spoken interview.",
  confidence: "Replace 'I think' and 'maybe' with what you actually did. Pause instead of filling silence.",
  communication: "Lead with the answer, then the detail. Aim for 60 to 90 seconds per answer.",
  capability: "Talk through your reasoning: the options you weighed and why you chose one.",
  skills: "Name the specific tools and one trade-off you made in every technical answer.",
  relevance: "Tie each example back to the role you are practising for.",
};

const SETUP = "/candidate/interview/setup";

/** A real interview comes first, then what is half done, then the weakest area. Someone new starts with the profile, because the questions follow it. */
export function nextStep({ invitation, openSession, scored, weakest, missing }) {
  if (invitation) {
    return {
      title: `Take your ${invitation.kind} interview`,
      text: `${invitation.jobTitle} at ${invitation.companyName}. The invitation expires ${formatDate(invitation.expiresAt, { day: "numeric", month: "long" })}.`,
      to: `/candidate/applications/${invitation.applicationId}`,
      action: "Open the invitation",
    };
  }
  if (openSession) {
    return {
      title: "Finish your open practice interview",
      text: `${openSession.role_title || "General"}, set up ${relativeTime(new Date(openSession.date).getTime())}.`,
      to: `/candidate/interview/room?s=${openSession.id}`,
      action: "Resume interview",
    };
  }
  if (scored && weakest) {
    const [key, value] = weakest;
    return { title: `Practise ${metricLabel(key).toLowerCase()}`, area: value, text: FOCUS_TIPS[key] || "It is your lowest area so far.", to: SETUP, action: "Start interview" };
  }
  if (scored) return { title: "Practise again", text: "Your scores for each area appear after your next scored interview.", to: SETUP, action: "Start interview" };
  if (missing) {
    return {
      title: "Finish your profile",
      text: `Interview questions follow your role, skills and CV. ${missing === 1 ? "One thing is" : `${missing} things are`} still missing.`,
      to: "/candidate/profile",
      action: "Complete profile",
      other: { to: SETUP, action: "Start interview" },
    };
  }
  return {
    title: "Take your first practice interview",
    text: "A 3-minute spoken interview with an AI interviewer about your field, then a report with a score for each area.",
    to: SETUP,
    action: "Start interview",
  };
}
