import { expect, it, vi } from "vitest";
import mountDust, { PICTURES, pointsOf } from "./dust";

it("draws every picture inside its frame, the same each time, with some of it orange", () => {
  for (const picture of PICTURES) {
    const points = pointsOf(picture, 600);
    expect(points).toEqual(pointsOf(picture, 600));
    let orange = 0;
    for (let n = 0; n < 600; n++) {
      const [x, y, , hot] = points.slice(n * 4, n * 4 + 4);
      expect(Math.abs(x)).toBeLessThan(1.2);
      expect(Math.abs(y)).toBeLessThan(1.25);
      orange += hot;
    }
    expect(orange).toBeGreaterThan(60);
    expect(orange).toBeLessThan(420);
  }
});

it("does nothing, and breaks nothing, where a canvas cannot be drawn on", () => {
  const dust = mountDust({ getContext: () => null }, { onPicture: vi.fn() });
  expect(() => { dust.play(true); dust.steer(1); dust.destroy(); }).not.toThrow();
});
