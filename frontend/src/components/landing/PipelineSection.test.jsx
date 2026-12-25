import { beforeAll, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import PipelineSection from "./PipelineSection";

// The stairs ask when they are on screen, and whether the reader minds movement.
beforeAll(() => {
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});

const mount = () => render(<MemoryRouter><PipelineSection /></MemoryRouter>);

it("tells all six steps in order, and who does each", () => {
  mount();
  const steps = screen.getAllByRole("heading", { level: 3 });
  expect(steps.map((h) => h.textContent)).toEqual(["Create the role", "Share the application link", "AI analyses every CV", "AI screening interview", "AI technical interview", "Your team decides"]);
  expect(steps.map((h) => h.closest("li").textContent.match(/Done by (You|AI)/)[1])).toEqual(["You", "You", "AI", "AI", "AI", "You"]);
});

it("starts the run from the beginning when asked, and keeps the photograph", async () => {
  mount();
  const [list, photo] = [screen.getByRole("list"), screen.getByRole("img", { name: /headphones/ })];
  await userEvent.setup().click(screen.getByRole("button", { name: "Run it again" }));
  expect(screen.getByRole("list")).not.toBe(list);
  expect(screen.getByRole("img", { name: /headphones/ })).toBe(photo);
  expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(6);
});
