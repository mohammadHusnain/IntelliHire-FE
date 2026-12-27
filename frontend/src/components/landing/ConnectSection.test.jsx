import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import ConnectSection from "./ConnectSection";
import { TOOLS } from "./connect/tools";

const states = () => screen.getAllByRole("switch").map((one) => one.getAttribute("aria-checked") === "true");

// Whatever is watched is on screen at once.
class Seen {
  constructor(tell) { this.tell = tell; }
  observe(target) { this.tell([{ isIntersecting: true, target }]); }
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", Seen);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("ConnectSection", () => {
  it("shows the five tools as switches that say what each would get", () => {
    render(<ConnectSection />);
    expect(screen.getAllByRole("switch").map((one) => one.getAttribute("aria-label"))).toEqual(["BambooHR", "Slack", "Zapier", "Workable", "Greenhouse"]);
    TOOLS.forEach(({ name, gets }) => expect(screen.getByRole("switch", { name })).toHaveAccessibleDescription(gets));
    expect(screen.getByRole("img", { name: "A smiling candidate during an interview" })).toHaveAttribute("srcset", expect.stringContaining("1918w"));
  });

  it("connects three tools by itself, one after another", () => {
    render(<ConnectSection />);
    expect(states()).toEqual([false, false, false, false, false]);
    act(() => void vi.advanceTimersByTime(3800));
    expect(states()).toEqual([true, false, false, false, false]);
    act(() => void vi.advanceTimersByTime(3000));
    expect(states()).toEqual([true, true, true, false, false]);
  });

  it("leaves the switches to the visitor from the first touch", () => {
    render(<ConnectSection />);
    fireEvent.click(screen.getByRole("switch", { name: "Greenhouse" }));
    act(() => void vi.advanceTimersByTime(9000));
    expect(states()).toEqual([false, false, false, false, true]);
    fireEvent.click(screen.getByRole("switch", { name: "Greenhouse" }));
    expect(states()).toEqual([false, false, false, false, false]);
  });

  it("does not claim a connection that is not there yet", () => {
    render(<ConnectSection />);
    expect(screen.getByText("Planned")).toBeInTheDocument();
    expect(screen.getByText(/These five connections are planned/)).toBeInTheDocument();
  });
});
