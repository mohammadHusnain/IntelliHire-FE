import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import PublicNavbar from "./PublicNavbar";

const mount = (props) => render(<MemoryRouter><PublicNavbar {...props} /></MemoryRouter>);

async function scrollTo(y) {
  window.scrollY = y;
  fireEvent.scroll(window);
  await act(() => new Promise((done) => requestAnimationFrame(done)));
}

afterEach(() => {
  window.scrollY = 0;
  vi.restoreAllMocks();
});

describe("PublicNavbar menu", () => {
  it("opens, locks the page, and Escape closes it and returns focus to the button", async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: "Menu" }));
    expect(screen.getByRole("navigation", { name: "Menu" })).toBeInTheDocument();
    expect(document.documentElement.style.overflow).toBe("hidden");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("navigation", { name: "Menu" })).not.toBeInTheDocument();
    expect(document.documentElement.style.overflow).toBe("");
    expect(screen.getByRole("button", { name: "Menu" })).toHaveFocus();
  });
});

describe("PublicNavbar on the landing page", () => {
  it("hides while scrolling down, returns while scrolling up, and folds its links past the hero", async () => {
    mount({ floating: true });
    const header = screen.getByRole("banner");
    const links = screen.getByRole("navigation", { name: "Primary" });
    expect(links).toHaveAttribute("data-folded", "false");

    await scrollTo(1500);
    expect(header).toHaveAttribute("data-hidden", "true");
    expect(links).toHaveAttribute("data-folded", "true");

    await scrollTo(1300);
    expect(header).toHaveAttribute("data-hidden", "false");

    await scrollTo(0);
    expect(header).toHaveAttribute("data-solid", "false");
    expect(links).toHaveAttribute("data-folded", "false");
  });

  it("comes back when the keyboard reaches it", async () => {
    // jsdom has focus but never answers :focus-visible for links.
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, "matches").mockImplementation(function (selector) {
      return selector === ":focus-visible" ? this === document.activeElement : matches.call(this, selector);
    });
    const user = userEvent.setup();
    mount({ floating: true });
    await scrollTo(1500);
    await user.tab();
    expect(screen.getByRole("banner")).toHaveAttribute("data-hidden", "false");
  });

  it("stays in place on the other public pages", async () => {
    mount();
    await scrollTo(1500);
    expect(screen.getByRole("banner")).toHaveAttribute("data-hidden", "false");
    expect(screen.getByRole("navigation", { name: "Primary" })).toHaveAttribute("data-folded", "false");
  });
});
