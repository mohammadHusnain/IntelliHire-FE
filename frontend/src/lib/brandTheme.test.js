import { describe, expect, it } from "vitest";
import { contrast, parseHex, themeOf } from "./brandTheme";

const WHITE = [255, 255, 255];
const rgb = (value) => (value.startsWith("#") ? [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) : value.match(/\d+/g).map(Number));
const hex = (parts) => `#${parts.map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
const STEPS = [0, 51, 102, 153, 204, 255];
const ALL = STEPS.flatMap((r) => STEPS.flatMap((g) => STEPS.map((b) => hex([r, g, b]))));

describe("company colours", () => {
  it("reads what people type and nothing else", () => {
    expect(["#b8812e", " B8812E ", "#B8812E"].map((t) => parseHex(t))).toEqual(["#B8812E", "#B8812E", "#B8812E"]);
    expect(["", null, "red", "#12345", "#1234567", "#GGGGGG", "#abc", "url(x)"].map((t) => parseHex(t))).toEqual(Array(8).fill(null));
    expect(parseHex("abc", { short: true })).toBe("#AABBCC");
  });

  it("changes nothing for a company without colours, and each colour works alone", () => {
    expect(themeOf()).toEqual({ vars: {}, darkSide: false, hasSecondary: false });
    expect(themeOf({ primaryColor: "", secondaryColor: "" }).vars).toEqual({});
    expect(themeOf({ primaryColor: "#0F9D8A" }).vars).not.toHaveProperty("--side");
    expect(themeOf({ secondaryColor: "#0F2A3D" }).vars).not.toHaveProperty("--orange");
    expect(themeOf({ secondaryColor: "#0F2A3D" }).darkSide).toBe(true);
    expect(themeOf({ secondaryColor: "#F3E9D2" }).darkSide).toBe(false);
  });

  it("keeps the chosen colours themselves on the buttons and the side menu", () => {
    const { vars } = themeOf({ primaryColor: "#b8812e", secondaryColor: "#3b2412" });
    expect([vars["--orange"], vars["--side"], vars["--brand-rgb"], vars["--deep-rgb"]]).toEqual(["#B8812E", "#3B2412", "184 129 46", "59 36 18"]);
  });

  it("is readable with every colour", () => {
    const weak = [];
    const need = (what, color, a, b, ratio) => contrast(a, b) < ratio && weak.push(`${what} with ${color}: ${contrast(a, b).toFixed(2)}`);
    for (const color of ALL) {
      const v = Object.fromEntries(Object.entries(themeOf({ primaryColor: color, secondaryColor: color }).vars).map(([k, value]) => [k, rgb(value)]));
      need("button", color, v["--on-brand"], v["--orange"], 4.5);
      need("button under the pointer", color, v["--on-brand"], v["--orange-hover"], 4.5);
      need("filled mark", color, v["--on-brand"], v["--brand-rgb"], 4.5);
      need("link on its soft ground", color, v["--brand-text-rgb"], v["--brand-soft-rgb"], 4.5);
      need("bar on white", color, v["--brand-rgb"], WHITE, 3);
      need("menu", color, v["--side-text"], v["--side"], 4.5);
      need("quiet menu words", color, v["--side-quiet"], v["--side"], 4.5);
      need("open menu row", color, v["--side-strong"], v["--side-active"], 4.5);
      need("menu row under the pointer", color, v["--side-strong"], v["--side-hover"], 4.5);
      need("initials", color, v["--side-chip-text"], v["--side-chip"], 4.5);
      need("mark of the open row", color, v["--side-mark"], v["--side-active"], 2);
      need("white words on a dark button", color, WHITE, v["--deep-rgb"], 4.5);
      need("dark button under the pointer", color, WHITE, v["--deep-hover-rgb"], 4.5);
    }
    expect(weak).toEqual([]);
  });
});
