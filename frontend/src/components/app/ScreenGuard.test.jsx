import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import ScreenGuard from "./ScreenGuard";

afterEach(() => vi.restoreAllMocks());

it("a broken screen says so and leaves the rest of the page alone", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const Broken = () => { throw new TypeError("rows is undefined"); };
  render(<><nav>Menu</nav><ScreenGuard><Broken /></ScreenGuard></>);
  expect(screen.getByText("Menu")).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("This page could not be shown");
  expect(screen.queryByText(/undefined/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Reload the page" })).toBeInTheDocument();
});
