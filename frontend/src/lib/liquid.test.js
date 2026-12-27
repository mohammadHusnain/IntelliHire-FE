import { describe, expect, it } from "vitest";
import { circle, neck, runningDrop, smooth, spring } from "./liquid";

const numbers = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number);

describe("neck", () => {
  it("joins two drops that are near, on both sides", () => {
    const d = neck([0, 0, 40], [60, 0, 12]);
    const n = numbers(d);
    expect(n.every(Number.isFinite)).toBe(true);
    // It starts below the line between them and ends above it, mirrored.
    expect(n[0]).toBeCloseTo(n[n.length - 2], 1);
    expect(n[1]).toBeCloseTo(-n[n.length - 1], 1);
  });

  it("snaps once they are too far apart, and is nothing when one holds the other", () => {
    expect(neck([0, 0, 40], [200, 0, 12])).toBe("");
    expect(neck([0, 0, 40], [10, 0, 12])).toBe("");
    expect(neck([0, 0, 0], [10, 0, 12])).toBe("");
  });

  it("is thinner the further it is stretched", () => {
    const width = (x) => Math.abs(numbers(neck([0, 0, 20], [x, 0, 20], 4))[1]);
    expect(width(90)).toBeLessThan(width(50));
  });
});

it("draws no circle without a size", () => {
  expect(circle(5, 5, 0)).toBe("");
  expect(circle(5, 5, 2)).toContain("M3 5");
});

it("eases softly between two values", () => {
  expect([0, 1, 1.5, 2, 3].map((v) => smooth(1, 2, v))).toEqual([0, 0, 0.5, 1, 1]);
});

it("comes to rest exactly on its goal", () => {
  const s = spring(0, 420, 36);
  s.to = 100;
  let frames = 0;
  while (s.step(1 / 60) && frames < 600) frames += 1;
  expect(frames).toBeLessThan(120);
  expect(s.value).toBe(100);
});

it("puts a drop straight at its first place", () => {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  const drop = runningDrop(path, 6);
  drop.to(50, 20);
  expect(path.getAttribute("d")).toContain("M44 20");
  drop.stop();
});
