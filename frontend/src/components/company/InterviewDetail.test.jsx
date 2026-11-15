import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import InterviewDetail from "./InterviewDetail";

const screening = {
  overall_score: 82, recommendation: "not_recommended", turns: [],
  report: {
    summary: "Clear and motivated.",
    metrics: { communication: { score: 8, comment: "Clear." } },
    fit: {
      meets_requirements: false,
      checks: [
        { key: "salary", label: "Salary expectation", status: "fail", detail: "Expects 300,000 PKR, above the maximum of 200,000 PKR." },
        { key: "work_arrangement", label: "Work arrangement", status: "pass", detail: "Confirmed: on-site work in Lahore." },
        { key: "graduation_year", label: "Graduation year", status: "info", detail: "2021" },
      ],
    },
  },
};

describe("InterviewDetail", () => {
  it("shows a screening's fit with the role's requirements next to the score", () => {
    render(<InterviewDetail value={screening} />);
    expect(screen.getByText("Outside the requirements")).toBeInTheDocument();
    expect(screen.getByText("Fit with the role's requirements")).toBeInTheDocument();
    expect(screen.getByText("Expects 300,000 PKR, above the maximum of 200,000 PKR.")).toBeInTheDocument();
    expect(screen.getByLabelText("Outside the requirement")).toBeInTheDocument();
    expect(screen.getByText("Not recommended")).toBeInTheDocument();
  });

  it("shows a technical interview's four KPIs without per-question scores", () => {
    const metrics = Object.fromEntries(
      ["communication", "conceptual_understanding", "technical_understanding", "problem_understanding"].map((k) => [k, { score: 7, comment: `${k} evidence` }]),
    );
    render(<InterviewDetail value={{ overall_score: 70, report: { summary: "Solid.", metrics, technical_relevance: "strong" }, turns: [{ index: 1, question_text: "How does an index work?", answer_text: "A B-tree.", score: null }] }} />);
    for (const label of ["Communication", "Conceptual understanding", "Technical understanding", "Problem understanding"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.queryByText(/Score .*\/10/)).not.toBeInTheDocument();
    expect(screen.queryByText("Fit with the role's requirements")).not.toBeInTheDocument();
  });
});
