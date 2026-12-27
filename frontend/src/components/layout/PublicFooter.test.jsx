import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { SECTION_EVENT } from "@/hooks/useSectionNav";
import PublicFooter from "./PublicFooter";

vi.mock("@/components/landing/VoiceHills", () => ({ default: () => null }));

it("sends candidates and companies to their own tab", async () => {
  const asked = vi.fn();
  const listen = (e) => asked(e.detail);
  window.addEventListener(SECTION_EVENT, listen);
  const user = userEvent.setup();
  render(<MemoryRouter><PublicFooter /></MemoryRouter>);
  await user.click(screen.getByRole("link", { name: "For candidates" }));
  await user.click(screen.getByRole("link", { name: "For companies" }));
  expect(asked.mock.calls.flat()).toEqual(["for-candidates", "for-companies"]);
  expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  window.removeEventListener(SECTION_EVENT, listen);
});
