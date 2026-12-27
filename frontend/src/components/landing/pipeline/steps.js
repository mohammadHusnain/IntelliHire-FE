import { Decision, Inbox, Ranking, Role, Screening, Technical } from "./pictures";

/** The six steps: who does it, what happens, and a small picture of it. */
export const STEPS = [
  { who: "You", title: "Create the role", desc: "Set the title, required skills, experience and any custom application fields. The application form is generated for you.", Show: Role },
  { who: "You", title: "Share the application link", desc: "Post it on LinkedIn, university groups, your talent communities or anywhere else. Every application lands in one place.", Show: Inbox },
  { who: "AI", title: "AI analyses every CV", desc: "Skills, education, projects and experience are extracted and scored against the role, producing a ranked shortlist.", Show: Ranking },
  { who: "AI", title: "AI screening interview", desc: "Shortlisted candidates complete a first-round interview assessing communication, motivation and role understanding.", Show: Screening },
  { who: "AI", title: "AI technical interview", desc: "Role-specific questions, personalised to each candidate's CV, test real technical depth.", Show: Technical },
  { who: "You", title: "Your team decides", desc: "One report combines CV match, screening and technical results with strengths and risks. People make the final call.", Show: Decision },
];
