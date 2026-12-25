import { beforeEach, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LazyMotion, domMax } from "motion/react";
import { MemoryRouter } from "react-router-dom";
import { ROLE_CATEGORIES } from "@/data/rolesData";

let tray;
vi.mock("./figures/cvTray", () => ({
  default: (_, counts, callbacks) => {
    tray = { counts, ...callbacks, show: vi.fn(), destroy: vi.fn() };
    return tray;
  },
}));
const { default: DisciplinesWall } = await import("./DisciplinesWall");

beforeEach(() => {
  render(<MemoryRouter><LazyMotion features={domMax} strict><DisciplinesWall /></LazyMotion></MemoryRouter>);
});

it("gives the tray one card for every role, and opens one field at a time", async () => {
  expect(tray.counts).toEqual(ROLE_CATEGORIES.map((c) => c.roles.length));
  expect(tray.show).toHaveBeenLastCalledWith({ field: 0, card: undefined });
  await userEvent.setup().click(screen.getByRole("button", { name: /Design$/ }));
  expect(screen.getByRole("button", { name: /Design$/ })).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("button", { name: /Engineering$/ })).toHaveAttribute("aria-expanded", "false");
});

it("raises a role's card from the keyboard and opens its preview", async () => {
  const user = userEvent.setup();
  const role = screen.getByRole("button", { name: "Backend Developer" });
  act(() => role.focus());
  expect(tray.show).toHaveBeenLastCalledWith({ field: 0, card: 1 });
  await user.keyboard("{Enter}");
  const dialog = await screen.findByRole("dialog", { name: "Backend Developer" });
  await waitFor(() => expect(within(dialog).getByRole("button", { name: "Close role preview" })).toHaveFocus());
});

it("opens the same preview from a card in the tray", async () => {
  act(() => tray.onPick({ field: 3, card: 0 }));
  expect(await screen.findByRole("dialog", { name: ROLE_CATEGORIES[3].roles[0] })).toBeInTheDocument();
});
