/**
 * Turns the film page into the video files the site plays.
 *
 *   npm run film                         both cuts, into src/assets/film
 *   npm run film -- --stills 2,9.5,28    only these moments, as pictures, into the --out folder
 *   npm run film -- --frames DIR         keeps the photographs, to try another --quality without filming again
 *
 * Needs a Chromium browser (CHROME) and ffmpeg (FFMPEG, with an H.264 encoder); both are looked up by default.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const { values: options } = parseArgs({
  options: {
    cut: { type: "string", multiple: true, default: ["wide", "tall"] },
    out: { type: "string", default: join(root, "src/assets/film") },
    stills: { type: "string" },
    workers: { type: "string", default: "4" },
    quality: { type: "string", default: "31" }, // lower is better and bigger
    frames: { type: "string" }, // keeps the photographs here, and uses them again the next time
  },
});
const FPS = 60;
const POSTER = 11.4; // the moment shown before the film plays
const CHROME = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((path) => path && existsSync(path));
const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
// Several films are photographed at once, and a browser slows down every window but the front one.
const NEVER_REST = ["--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows"];

const work = mkdtempSync(join(tmpdir(), "film-"));
const photos = resolve(options.frames ?? work);
// Without hmr and watch: a file saved meanwhile would reload the film in the middle of a photograph.
const server = await createServer({ root, logLevel: "error", server: { port: 5190, hmr: false, watch: null } });
await server.listen();

const browser = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${join(work, "browser")}`, "--no-first-run", "--hide-scrollbars", "--force-color-profile=srgb", ...NEVER_REST, "about:blank"]);
const address = await new Promise((resolve) => browser.stderr.on("data", (text) => {
  const found = /ws:\/\/\S+/.exec(text);
  if (found) resolve(found[0]);
}));

const socket = new WebSocket(address);
await new Promise((resolve) => { socket.onopen = resolve; });
const answers = new Map();
socket.onmessage = ({ data }) => {
  const { id, result, error } = JSON.parse(data);
  if (!answers.has(id)) return;
  const [resolve, reject] = answers.get(id);
  answers.delete(id);
  if (error) reject(new Error(error.message));
  else resolve(result);
};
let count = 0;
const ask = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  answers.set(++count, [resolve, reject]);
  socket.send(JSON.stringify({ id: count, method, params, sessionId }));
});

/** Opens the film in a tab of its own; the result draws one moment and photographs it. */
async function openFilm(cut) {
  const { targetId } = await ask("Target.createTarget", { url: "about:blank", newWindow: true });
  const { sessionId } = await ask("Target.attachToTarget", { targetId, flatten: true });
  const run = async (expression) => {
    const { result, exceptionDetails } = await ask("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const [width, height] = cut === "tall" ? [1080, 1350] : [1920, 1080];
  await ask("Emulation.setFocusEmulationEnabled", { enabled: true }, sessionId);
  await ask("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
  await ask("Page.navigate", { url: `${server.resolvedUrls.local[0]}film/?still&cut=${cut}` }, sessionId);
  while (!(await run("Boolean(window.film?.seek)").catch(() => false))) await sleep(100);
  await sleep(500); // the drawer of CVs first notices that it is on screen
  return async (seconds, format = "png") => {
    await run(`film.seek(${seconds})`);
    const { data } = await ask("Page.captureScreenshot", { format, optimizeForSpeed: format === "png", ...(format === "webp" && { quality: 82 }) }, sessionId);
    return Buffer.from(data, "base64");
  };
}

function encode(frames, file) {
  const { status, stderr } = spawnSync(FFMPEG, [
    ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(frames, "%05d.png")],
    ["-pix_fmt", "nv12", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"],
    ["-c:v", "h264_qsv", "-global_quality", options.quality, "-preset", "veryslow", "-bf", "3", "-g", "240", "-movflags", "+faststart", file],
  ].flat());
  if (status !== 0) throw new Error(`${stderr}`);
}

mkdirSync(options.out, { recursive: true });
try {
  for (const cut of options.cut) {
    if (options.stills) {
      const shoot = await openFilm(cut);
      for (const at of options.stills.split(",")) writeFileSync(join(options.out, `${cut}-${at.padStart(5, "0")}.webp`), await shoot(+at, "webp"));
      continue;
    }
    const frames = join(photos, cut);
    const [total, workers] = [30 * FPS, +options.workers];
    if (!existsSync(frames) || readdirSync(frames).length < total) {
      mkdirSync(frames, { recursive: true });
      await Promise.all(Array.from({ length: workers }, async (_, n) => {
        const shoot = await openFilm(cut);
        const [from, to] = [n, n + 1].map((part) => Math.round((part * total) / workers));
        for (let i = from; i < to; i++) writeFileSync(join(frames, `${String(i).padStart(5, "0")}.png`), await shoot(i / FPS));
      }));
    }
    writeFileSync(join(options.out, `${cut}.webp`), await (await openFilm(cut))(POSTER, "webp"));
    encode(frames, join(options.out, `${cut}.mp4`));
  }
} finally {
  await ask("Browser.close").catch(() => {});
  await server.close();
  await new Promise((resolve) => (browser.exitCode === null ? browser.once("exit", resolve) : resolve()));
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit(0);
