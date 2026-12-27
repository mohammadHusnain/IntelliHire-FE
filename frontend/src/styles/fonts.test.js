import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const files = readdirSync(join(root, "src"), { recursive: true })
  .map((path) => `src/${path.replaceAll("\\", "/")}`)
  .filter((path) => /\.(css|jsx?)$/.test(path) && !path.includes(".test.") && path !== "src/styles/fonts.css");
const breaks = (rule) => files.flatMap((path) => readFileSync(join(root, path), "utf8").split("\n").filter((line) => rule.test(line)).map((line) => `${path}: ${line.trim()}`));

describe("one typeface for the whole product", () => {
  it("is named in styles/fonts.css only; everything else reads it from there", () => {
    expect(breaks(/font-family:(?!\s*(var\(--font-|inherit))/)).toEqual([]);
    expect(breaks(/fontFamily:(?!\s*["'](var\(--font-|inherit))/)).toEqual([]);
  });

  it("has no slanted style, so nothing asks the browser to fake one", () => {
    expect(breaks(/font-style:\s*italic|className=.*\bitalic\b/)).toEqual([]);
  });

  it("comes from our own server", () => {
    expect(readFileSync(join(root, "index.html"), "utf8")).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    expect(breaks(/fonts\.(googleapis|gstatic)\.com/)).toEqual([]);
  });
});
