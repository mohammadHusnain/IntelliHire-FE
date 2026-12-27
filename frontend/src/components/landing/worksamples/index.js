import { Component, Latency, Level, Pipeline, Request } from "./engineering";
import { Matrix, Scatter } from "./data";
import { Edited, Flow, Priorities, States, Week } from "./design";

const SAMPLES = [
  [Component, "Frontend Developer", "Design Systems Engineer"],
  [Request, "Backend Developer", "Full Stack Developer", "Data Engineer", "Solution Architect"],
  [Pipeline, "DevOps Engineer", "Cloud Engineer", "Platform Engineer", "QA / Test Engineer"],
  [Latency, "Site Reliability Engineer (SRE)"],
  [Level, "Game Developer", "AR/VR Developer"],
  [Scatter, "Data Scientist", "Data Analyst"],
  [Matrix, "Machine Learning Engineer", "AI Engineer", "NLP Engineer", "Computer Vision Engineer"],
  [Flow, "Product Designer", "Mobile Developer (iOS/Android)"],
  [States, "UI/UX Designer"],
  [Priorities, "Product Manager", "Business Analyst"],
  [Week, "Engineering Manager", "Technical Project Manager", "Scrum Master"],
  [Edited, "Technical Writer", "Developer Relations Engineer"],
];
/** Role name to the drawing of its work. Not every role has one. */
export const WORK_SAMPLES = new Map(SAMPLES.flatMap(([Sample, ...roles]) => roles.map((role) => [role, Sample])));
