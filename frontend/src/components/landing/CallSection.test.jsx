import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CallSection from "./CallSection";
import { LENGTH, TOPICS, clock, topicAt, voicePath } from "./call/script";

let still = false;
beforeEach(() => {
  still = false;
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} }); // never on screen: nothing plays by itself
  vi.stubGlobal("matchMedia", () => ({ matches: still, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => vi.unstubAllGlobals());

const known = () => screen.getAllByRole("listitem").filter((li) => li.dataset.known === "true").map((li) => li.firstChild.textContent);
const slider = () => screen.getByRole("slider", { name: "Moment of the call" });

it("is a call of exactly three minutes, topic after topic", () => {
  expect(LENGTH).toBe(180);
  expect(TOPICS.reduce((sum, topic) => sum + topic.seconds, 0)).toBe(LENGTH);
  expect(TOPICS.every((topic) => topic.known > topic.from + topic.asks && topic.known < topic.from + topic.seconds)).toBe(true);
  expect([clock(0), clock(78), clock(180)]).toEqual(["0:00", "1:18", "3:00"]);
  expect([topicAt(0).topic, topicAt(27).topic, topicAt(28).topic, topicAt(179).topic]).toEqual(["Introduction", "Introduction", "Current work", "Start date"]);
});

it("draws one bar for every second somebody speaks, and never both voices at once", () => {
  const seconds = (asking) => [...voicePath(asking).matchAll(/M([\d.]+) /g)].map((m) => Number(m[1]));
  const [asks, answers] = [seconds(true), seconds(false)];
  expect(asks.some((second) => answers.includes(second))).toBe(false);
  expect(answers.length).toBeGreaterThan(asks.length * 2); // the candidate does most of the talking
  expect(asks.length + answers.length).toBeLessThanOrEqual(LENGTH);
});

it("writes an answer down once it was given, wherever the call is dragged to", () => {
  render(<CallSection />);
  expect(known()).toEqual([]);
  fireEvent.change(slider(), { target: { value: "78" } });
  expect(known()).toEqual(["Introduction", "Current work", "Experience"]);
  expect(slider()).toHaveAttribute("aria-valuetext", "1:18, Experience");
  expect(screen.getByRole("button", { name: "Play the call" })).toBeInTheDocument();
  fireEvent.change(slider(), { target: { value: "180" } });
  expect(known()).toHaveLength(TOPICS.length);
  fireEvent.change(slider(), { target: { value: "20" } });
  expect(known()).toEqual(["Introduction"]);
  expect(document.querySelector(".call-track").style.getPropertyValue("--t")).toBe(String(20 / LENGTH));
});

it("can be paused, played and started over", async () => {
  render(<CallSection />);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Pause the call" }));
  await user.click(screen.getByRole("button", { name: "Play the call" }));
  fireEvent.change(slider(), { target: { value: "180" } });
  await user.click(screen.getByRole("button", { name: "Play the call again" }));
  expect(slider()).toHaveValue("0");
});

it("stands at its end for a reader who does not want movement", () => {
  still = true;
  render(<CallSection />);
  expect(slider()).toHaveValue("180");
  expect(known()).toHaveLength(TOPICS.length);
});

it("names the limits in a few words each", () => {
  render(<CallSection />);
  const limits = within(screen.getAllByRole("list").at(-1)).getAllByRole("listitem");
  expect(limits.map((li) => li.textContent)).toEqual(["7 days to take the call", "5 practice interviews a day", "50 free CV analyses a month"]);
});
