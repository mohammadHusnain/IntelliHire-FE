import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import HeroVisual from "./HeroVisual";
import { SHEETS, STAGE_H, STAGE_W, nameLines, project, raisedSheet } from "./heroDesk";

describe("HeroVisual", () => {
  it("keeps the still picture where the browser cannot draw 3D, with the role on the raised CV", async () => {
    const { container } = render(<HeroVisual picked={10} role="Data Analyst" />);
    await new Promise((r) => setTimeout(r, 800));
    expect(container.querySelector("canvas")).not.toBeInTheDocument();
    expect(container.firstChild).toHaveAttribute("data-visual", "still");
    expect([...container.querySelectorAll("text")].map((t) => t.textContent)).toEqual(["Data", "Analyst"]);
  });

  it("raises a real sheet for every role, and another one for the next in the list", () => {
    for (let n = 0; n < 34; n++) {
      expect(SHEETS[raisedSheet(n)]).toBeDefined();
      expect(raisedSheet(n)).not.toBe(raisedSheet(null));
      expect(raisedSheet(n)).not.toBe(raisedSheet(n + 1));
    }
  });

  it("leaves the ground behind the search clear", () => {
    const [left, right, bottom] = [-290, 290, 0.7 * STAGE_H - STAGE_H / 2];
    for (const s of SHEETS) {
      const [x, y] = project(s.u, s.v + 165);
      expect(Math.abs(x)).toBeLessThan(STAGE_W);
      if (y < bottom) expect(x < left || x > right).toBe(true);
    }
  });

  it("prints long names on two lines, without brackets", () => {
    expect(nameLines("Site Reliability Engineer (SRE)")).toEqual(["Site Reliability", "Engineer"]);
    expect(nameLines(null)).toEqual([]);
  });
});
