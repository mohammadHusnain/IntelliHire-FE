import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import LiquidDrop from "./LiquidDrop";

afterEach(() => vi.unstubAllGlobals());

describe("LiquidDrop", () => {
  it("appears once its place is known, and ignores a size report that comes after it is gone", () => {
    let report;
    vi.stubGlobal("ResizeObserver", class {
      constructor(callback) { report = callback; }
      observe() {}
      disconnect() {}
    });
    const { container, unmount } = render(<div><LiquidDrop at={0} place={() => [4, 8]} /></div>);
    const svg = container.querySelector("svg");
    expect(svg).toHaveStyle({ opacity: "0" });
    report();
    expect(svg).toHaveStyle({ opacity: "1" });
    expect(svg.querySelector("path").getAttribute("d")).toContain("M");
    unmount();
    expect(report).not.toThrow();
  });
});
