import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SectionSlot from "./SectionSlot";

const HEIGHTS = ["10px", "20px", "30px"];

describe("SectionSlot", () => {
  it("holds the section's place and id until it arrives", async () => {
    let arrive;
    const load = () => new Promise((done) => { arrive = done; });
    render(<SectionSlot id="roles" heights={HEIGHTS} load={load} />);
    expect(document.getElementById("roles")).toHaveAttribute("data-section-loading");
    arrive({ default: () => <section id="roles">Roles are here</section> });
    expect(await screen.findByText("Roles are here")).toBeInTheDocument();
    expect(document.querySelector("[data-section-loading]")).toBeNull();
  });

  it.each([
    ["cannot load", () => Promise.reject(new Error("offline"))],
    ["breaks", () => Promise.resolve({ default: () => { throw new Error("broken"); } })],
  ])("leaves out a section that %s and keeps the rest of the page", async (_, load) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <>
        <SectionSlot heights={HEIGHTS} load={load} />
        <p>Footer</p>
      </>,
    );
    await vi.waitFor(() => expect(document.querySelector("[data-section-loading]")).toBeNull());
    expect(screen.getByText("Footer")).toBeInTheDocument();
  });
});
