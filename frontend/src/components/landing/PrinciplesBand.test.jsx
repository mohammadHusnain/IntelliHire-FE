import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LazyMotion, domMax } from "motion/react";
import PrinciplesBand from "./PrinciplesBand";

const show = () => render(<LazyMotion features={domMax}><PrinciplesBand /></LazyMotion>).container;

describe("PrinciplesBand", () => {
  it("says the principle in one heading and the four parts of it", () => {
    show();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("AI assists. People decide");
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Human in control", "Candidate respect", "Consistent evaluation", "Explainable scores"]);
  });

  it("leaves the full stop open until somebody decides, and lets them overrule the AI", async () => {
    const user = userEvent.setup();
    const stop = show().querySelector("[data-stop]");
    expect(stop).toHaveAttribute("data-decided", "false");
    expect(screen.getByRole("status")).toHaveTextContent("It waits for you");

    await user.click(screen.getByRole("button", { name: "Not yet" }));
    expect(stop).toHaveAttribute("data-decided", "true");
    expect(screen.getByRole("status")).toHaveTextContent("You overruled the AI");

    await user.click(screen.getByRole("button", { name: "Invite" }));
    expect(screen.getByRole("button", { name: "Invite" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Not yet" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("status")).toHaveTextContent("You agreed");
  });

  it("lets the interview be moved to any time of the day", () => {
    show();
    const time = screen.getByRole("slider", { name: "Pick a time for the interview" });
    expect(time).toHaveAttribute("aria-valuetext", "Sunday, 21:40");
    fireEvent.change(time, { target: { value: "430" } });
    expect(time).toHaveAttribute("aria-valuetext", "Sunday, 07:10");
  });
});
