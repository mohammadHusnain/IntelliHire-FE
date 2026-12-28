import { describe, expect, it } from "vitest";
import { prepareLogo, readLogo, sizedSvg } from "./logoFile";

/** A picture of `rows`: "." see-through, "w" white, "d" dark, "g" gold. */
function picture(rows) {
  const PIXEL = { ".": [0, 0, 0, 0], w: [255, 255, 255, 255], d: [20, 20, 20, 255], g: [184, 129, 46, 255] };
  return { width: rows[0].length, height: rows.length, data: Uint8ClampedArray.from(rows.flatMap((row) => [...row].flatMap((p) => PIXEL[p]))) };
}

describe("readLogo", () => {
  it("finds the drawing inside see-through or white edges, and never cuts into it", () => {
    expect(readLogo(picture(["......", "..gg..", "..gg..", "......"]))).toEqual({ box: { x: 2, y: 1, width: 2, height: 2 }, needsDark: false });
    expect(readLogo(picture(["wwwwww", "wgwwgw", "wwwwww"])).box).toEqual({ x: 1, y: 1, width: 4, height: 1 });
    expect(readLogo(picture(["gggg", "gddg", "gggg"])).box).toEqual({ x: 0, y: 0, width: 4, height: 3 }); // a coloured card stays whole
  });

  it("asks for a dark ground only for a light drawing on nothing", () => {
    expect(readLogo(picture([".......", ".w...w.", ".wwwww.", ".w...w.", "......."])).needsDark).toBe(true);
    expect(readLogo(picture(["......", ".dddd.", ".dwwd.", ".dddd.", "......"])).needsDark).toBe(false); // white inside a dark shape
    expect(readLogo(picture([".wwwwww.", ".wwddww.", ".wwwwww.", "........"])).needsDark).toBe(false); // a white card
    expect(readLogo(picture(["wwww", "wwgw", "wwww"])).needsDark).toBe(false);
  });

  it("knows an empty picture", () => {
    expect(readLogo(picture(["....", "...."]))).toBeNull();
    expect(readLogo(picture(["wwww", "wwww"]))).toBeNull();
  });
});

describe("sizedSvg", () => {
  const sizeOf = (svg) => {
    const root = new DOMParser().parseFromString(sizedSvg(svg), "image/svg+xml").documentElement;
    return ["width", "height", "viewBox"].map((name) => root.getAttribute(name));
  };
  const NS = 'xmlns="http://www.w3.org/2000/svg"';
  it("gives every SVG a large size in its own shape", () => {
    expect(sizeOf(`<svg ${NS} viewBox="0 0 24 12"/>`)).toEqual(["1024", "512", "0 0 24 12"]);
    expect(sizeOf(`<svg ${NS} width="32px" height="64px"/>`)).toEqual(["512", "1024", "0 0 32 64"]);
    expect(sizeOf(`<svg ${NS} width="100%" height="100%"/>`)).toEqual(["1024", "1024", "0 0 512 512"]);
    expect(() => sizedSvg("<html/>")).toThrow();
  });
});

describe("prepareLogo", () => {
  it("says what is wrong in plain words", async () => {
    await expect(prepareLogo({ size: 11 * 1024 * 1024, name: "a.png", type: "image/png" })).rejects.toThrow("Choose an image under 10 MB.");
    await expect(prepareLogo(new File(["not an svg"], "a.svg", { type: "image/svg+xml" }))).rejects.toThrow("Save it as PNG or JPG");
  });
});
