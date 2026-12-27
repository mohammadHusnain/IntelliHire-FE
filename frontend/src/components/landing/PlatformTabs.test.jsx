import { beforeAll, describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { LazyMotion } from "motion/react";
import features from "@/lib/motionFeatures";
import { scrollToSection } from "@/hooks/useSectionNav";
import PlatformTabs from "./PlatformTabs";

beforeAll(() => {
  window.scrollTo = () => {};
});

const mount = () =>
  render(
    <MemoryRouter>
      <LazyMotion features={features} strict>
        <PlatformTabs />
      </LazyMotion>
    </MemoryRouter>,
  );

describe("PlatformTabs", () => {
  it("moves between the two sides with the arrow keys", async () => {
    mount();
    expect(screen.getAllByRole("article")).toHaveLength(3);
    screen.getByRole("tab", { name: "For companies" }).focus();
    await userEvent.setup().keyboard("{ArrowRight}");
    const tab = screen.getByRole("tab", { name: "For candidates" });
    expect(tab).toHaveFocus();
    expect(tab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "For candidates" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start practising free" })).toHaveAttribute("href", "/register?role=individual");
  });

  it("opens the side a link asks for", () => {
    mount();
    act(() => void scrollToSection("for-candidates"));
    expect(screen.getByRole("heading", { name: "Talent communities" })).toBeInTheDocument();
  });
});
