export const OPEN = ["in_progress", "invited", "interrupted"];
export const SCORING = ["completed", "incomplete", "evaluating"];

export const FIELDS = ["Engineering", "Data", "Product", "Design", "Marketing", "Business", "Other"];
export const LEVELS = [{ value: "entry", label: "Entry level" }, { value: "mid", label: "Mid level" }, { value: "senior", label: "Senior" }];
export const STYLES = [
  { value: "general", label: "General", hint: "Behavioural: teamwork, challenges, motivation" },
  { value: "technical", label: "Technical", hint: "Practical questions on your stack or field" },
  { value: "mixed", label: "Mixed", hint: "A bit of both" },
];
// Suggestions for the "focus" chips when no catalog role is picked; a catalog role adds its own focus skills.
export const FOCUS_SUGGESTIONS = {
  Engineering: ["React", "Node.js", "Python", "Django", "Java", "Spring Boot", ".NET", "Flutter", "AWS", "SQL"],
  Data: ["SQL", "Python", "Pandas", "Power BI", "Machine Learning", "Statistics"],
  Product: ["Roadmaps", "User research", "Agile", "Prioritisation", "Metrics"],
  Design: ["Figma", "UX research", "Design systems", "Prototyping", "Accessibility"],
  Marketing: ["SEO", "Content", "Social media", "Google Ads", "Analytics"],
  Business: ["Business development", "B2B sales", "Negotiation", "CRM", "Operations", "Finance"],
  Other: [],
};
export const NOTES_MAX = 500;

const labelOf = (options, value) => options.find((o) => o.value === value)?.label || "";
export const levelLabel = (value) => labelOf(LEVELS, value);
export const styleLabel = (value) => labelOf(STYLES, value);
