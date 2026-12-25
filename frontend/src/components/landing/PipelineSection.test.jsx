import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import PipelineSection from "./PipelineSection";
import { StepBar } from "./PinnedSteps";

it("tells all six steps, and who does each, where a section cannot be held still", () => {
  render(<MemoryRouter><PipelineSection /></MemoryRouter>);
  const steps = screen.getAllByRole("heading", { level: 3 });
  expect(steps).toHaveLength(6);
  expect(steps.map((h) => h.closest("li").textContent.match(/Done by (You|AI)/)[1])).toEqual(["You", "You", "AI", "AI", "AI", "You"]);
});

it("reaches every step from the keyboard", async () => {
  const go = vi.fn();
  render(<StepBar steps={["Create", "Share", "Decide"]} step={1} onStep={go} label="Steps" />);
  expect(screen.getByRole("button", { name: "Step 2: Share" })).toHaveAttribute("aria-current", "step");
  const user = userEvent.setup();
  await user.tab();
  await user.tab();
  await user.tab();
  await user.keyboard("{Enter}");
  expect(go).toHaveBeenCalledWith(2);
});
