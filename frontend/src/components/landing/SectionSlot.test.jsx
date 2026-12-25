import { lazy } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SectionSlot from "./SectionSlot";

const HEIGHTS = ["10px", "20px", "30px"];

describe("SectionSlot", () => {
  it("holds the section's place and id until it arrives", async () => {
    let arrive;
    const Late = lazy(() => new Promise((done) => { arrive = done; }));
    render(<SectionSlot id="roles" heights={HEIGHTS}><Late /></SectionSlot>);
    expect(document.getElementById("roles")).toHaveAttribute("data-section-loading");
    arrive({ default: () => <section id="roles">Roles are here</section> });
    expect(await screen.findByText("Roles are here")).toBeInTheDocument();
    expect(document.querySelector("[data-section-loading]")).toBeNull();
  });

  it("leaves out a section that cannot load and keeps the rest of the page", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const Broken = lazy(() => Promise.reject(new Error("offline")));
    render(
      <>
        <SectionSlot heights={HEIGHTS}><Broken /></SectionSlot>
        <p>Footer</p>
      </>,
    );
    await vi.waitFor(() => expect(document.querySelector("[data-section-loading]")).toBeNull());
    expect(screen.getByText("Footer")).toBeInTheDocument();
  });
});
