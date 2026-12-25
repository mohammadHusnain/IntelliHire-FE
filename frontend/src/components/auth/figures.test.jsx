import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CandidateCard, CompanyCard } from "./AccountCard";
import AuthStory from "./AuthStory";

const POINTS = ["AI interviews", "Clear reports", "People decide"];
// jsdom knows no AnimationEvent, so React listens for the prefixed name there.
const runOut = (name) => fireEvent(screen.getByRole("button", { name }).closest("li").querySelector("i"), new Event("webkitAnimationEnd", { bubbles: true }));

describe("AuthStory", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("goes on when a promise's clock has run out, and starts again after the last", () => {
    render(<AuthStory points={POINTS} />);
    expect(screen.getByRole("img", { name: /technical interview/ })).toBeInTheDocument();
    runOut("AI interviews");
    expect(screen.getByRole("img", { name: /candidate report/i })).toBeInTheDocument();
    runOut("Clear reports");
    runOut("People decide");
    expect(screen.getByRole("button", { name: "AI interviews" })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows the promise that is picked, and can be paused", async () => {
    const user = userEvent.setup();
    const { container } = render(<AuthStory points={POINTS} />);
    await user.click(screen.getByRole("button", { name: "People decide" }));
    expect(screen.getByRole("img", { name: /finalists/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Pause the story" }));
    fireEvent.blur(screen.getByRole("button", { name: "Play the story" }));
    fireEvent.pointerLeave(container.firstChild);
    expect(container.firstChild).toHaveAttribute("data-run", "false");
  });

  it("stands still, without a pause button, for people who asked for less motion", () => {
    vi.stubGlobal("matchMedia", (query) => ({ matches: query.includes("reduce"), media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    render(<AuthStory points={POINTS} />);
    expect(screen.queryByRole("button", { name: /the story/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(3);
  });
});

describe("the card beside the registration", () => {
  const empty = { fullName: "", email: "a@b.co", password: "Secret-123", desiredRole: "", skills: [], linkedIn: "", github: "", cvFileName: "" };
  const full = { ...empty, fullName: "Sara Malik", desiredRole: "Data Analyst", skills: ["SQL", "Python", "Excel", "Pandas", "NumPy", "Git", "R"], linkedIn: "https://www.linkedin.com/in/sara/", github: "https://github.com/sara", cvFileName: "cv.pdf" };

  it("fills in with the form, and never shows the email or the password", () => {
    const { container, rerender } = render(<CandidateCard person={empty} />);
    expect(container).toHaveTextContent("0 of 6");
    rerender(<CandidateCard person={full} />);
    for (const text of ["SM", "Sara Malik", "Data Analyst", "+2", "linkedin.com/in/sara", "github.com/sara", "cv.pdf", "6 of 6"]) expect(container).toHaveTextContent(text);
    expect(container).not.toHaveTextContent(/a@b\.co|Secret/);
    expect(container).not.toHaveTextContent("Complete");
  });

  it("is stamped only when everything is there", () => {
    const { container, rerender } = render(<CandidateCard person={{ ...full, github: "somewhere else" }} stamped />);
    expect(container).toHaveTextContent("5 of 6");
    expect(container).not.toHaveTextContent("Complete");
    rerender(<CandidateCard person={full} stamped />);
    expect(container).toHaveTextContent("Complete");
  });

  it("shows a company its own job page", () => {
    const { container } = render(<CompanyCard company={{ companyName: "Cedar Labs", industry: "Technology", phone: "", companySize: "", website: "", logoPreview: null }} />);
    expect(container).toHaveTextContent("Cedar Labs");
    expect(container).toHaveTextContent("2 of 3");
  });
});
