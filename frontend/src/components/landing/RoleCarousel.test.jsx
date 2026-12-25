import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { LazyMotion } from "motion/react";
import features from "@/lib/motionFeatures";
import RoleCarousel from "./RoleCarousel";
import RolePopup from "./RolePopup";

// jsdom has no layout, so there is nothing to observe
globalThis.ResizeObserver ??= class {
  observe() {}
  disconnect() {}
};

const mount = (ui = <RoleCarousel />) => {
  render(
    <MemoryRouter>
      <LazyMotion features={features} strict>
        {ui}
      </LazyMotion>
    </MemoryRouter>,
  );
  return userEvent.setup();
};

describe("RoleCarousel", () => {
  it("shows each role once, each with its own question", () => {
    mount();
    const cards = within(screen.getByRole("list", { name: "Roles" })).getAllByRole("button");
    expect(cards).toHaveLength(12);
    expect(new Set(cards.map((c) => c.children[2].textContent)).size).toBe(12);
    for (const card of cards) expect(card.querySelector("svg")).toBeInTheDocument();
  });

  it("opens from the keyboard, and carries the role to sign-up", async () => {
    const user = mount();
    const card = screen.getByRole("button", { name: /product designer/i });
    card.focus();
    await user.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog", { name: "Product Designer" });
    expect(within(dialog).getByRole("link", { name: "Practise this interview" })).toHaveAttribute(
      "href",
      "/register?role=individual&target=Product%20Designer",
    );
    expect(within(dialog).getByRole("button", { name: "Close role preview" })).toHaveFocus();
  });

  // The closing animation never finishes in jsdom, so this checks the request to close.
  it("asks to close on Escape", async () => {
    const onClose = vi.fn();
    const user = mount(<RolePopup role={{ name: "Product Designer", category: "Design" }} onClose={onClose} />);
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });
});
