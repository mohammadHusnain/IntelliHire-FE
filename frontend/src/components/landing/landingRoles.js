import { ROLE_CATEGORIES } from "@/data/rolesData";
import { buildQuestions } from "@/lib/interview/questionBank";
import { hashSeed } from "@/lib/motion";

const CAROUSEL = [
  "Frontend Developer",
  "Backend Developer",
  "Data Scientist",
  "Machine Learning Engineer",
  "DevOps Engineer",
  "Site Reliability Engineer (SRE)",
  "Product Designer",
  "UI/UX Designer",
  "Product Manager",
  "Engineering Manager",
  "Technical Writer",
  "Game Developer",
];

const categoryByRole = Object.fromEntries(
  ROLE_CATEGORIES.flatMap((c) => c.roles.map((r) => [r, c.category])),
);

export const CAROUSEL_ROLES = CAROUSEL.map((name) => ({ name, category: categoryByRole[name] }));
export const ROLE_COUNT = ROLE_CATEGORIES.reduce((n, c) => n + c.roles.length, 0);

export function sampleQuestions(role, count = 3) {
  return buildQuestions({
    role,
    type: "role-specific",
    difficulty: "mid",
    count,
    seed: hashSeed(role),
  });
}
