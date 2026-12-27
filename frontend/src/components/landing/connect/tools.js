import { Bamboo, Greenhouse, Slack, Workable, Zapier } from "./logos";

/** None of these connections exists yet: the section says so while this is true. */
export const PLANNED = true;

/** The five tools of the list, and what each would get from an interview. */
export const TOOLS = [
  { name: "BambooHR", gets: "Hires become employee records", Logo: Bamboo },
  { name: "Slack", gets: "Results land in your hiring channel", Logo: Slack },
  { name: "Zapier", gets: "A new score can start any Zap", Logo: Zapier },
  { name: "Workable", gets: "Scores appear next to the candidate", Logo: Workable },
  { name: "Greenhouse", gets: "The report joins the application", Logo: Greenhouse },
];
