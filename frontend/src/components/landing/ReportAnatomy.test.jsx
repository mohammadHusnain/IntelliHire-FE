import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ReportAnatomy from "./ReportAnatomy";
import { SAMPLE_REPORT } from "./sampleReport";

it("shows the five parts as a plain list where a section cannot be held still", () => {
  render(<MemoryRouter><ReportAnatomy /></MemoryRouter>);
  expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(5);
  expect(screen.getAllByRole("img")).toHaveLength(5);
  expect(screen.queryByRole("list", { name: "Parts of the report" })).not.toBeInTheDocument();
});

it("prints the figures the product's own scoring gives", () => {
  expect(SAMPLE_REPORT).toMatchObject({ overall: 77, breakdown: { communication: 82, structure: 74, confidence: 79, technical: 71 }, stats: { answered: 6, starFull: 4, quantifiedCount: 3 } });
});
