import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import ReportAnatomy from "./ReportAnatomy";
import { SAMPLE_REPORT } from "./sampleReport";

const mount = () => render(<MemoryRouter><ReportAnatomy /></MemoryRouter>).container;

it("opens on the overall score, and moves the marker to the score that is picked", async () => {
  const page = mount();
  const reading = page.querySelector("[aria-live]");
  const marker = page.querySelector(".rp-marker");
  expect(reading).toHaveTextContent("Overall: 77");
  expect(reading).toHaveTextContent("Strong");
  expect(marker.style.getPropertyValue("--to")).toBe("77%");

  const technical = screen.getByRole("button", { name: "Technical relevance" });
  await userEvent.setup().click(technical);
  expect(technical).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "Overall" })).toHaveAttribute("aria-pressed", "false");
  expect(reading).toHaveTextContent("Technical relevance: 71");
  expect(marker.style.getPropertyValue("--to")).toBe("71%");
});

it("shows the product's own four levels, and the findings of the report", () => {
  const page = mount();
  expect([...page.querySelectorAll(".rp-levels li")].map((li) => li.textContent)).toEqual(["0Needs practice", "55Developing", "70Strong", "85Interview ready"]);
  expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Structure, checked", "Strengths and focus areas", "A plan for the next attempt"]);
  expect(page).toHaveTextContent("4 of 6 answers with situation, action and result");
});

it("prints the figures the product's own scoring gives", () => {
  expect(SAMPLE_REPORT).toMatchObject({ overall: 77, breakdown: { communication: 82, structure: 74, confidence: 79, technical: 71 }, stats: { answered: 6, starFull: 4, quantifiedCount: 3 } });
});
