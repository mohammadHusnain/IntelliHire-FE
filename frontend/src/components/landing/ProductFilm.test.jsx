import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ProductFilm from "./ProductFilm";

let watchers;
let play;
let pause;

/** Moves the film near the screen, or onto it, for the watchers that look at that distance. */
const show = (visible, margin = "0px") => act(() => watchers.filter((w) => w.margin === margin).forEach((w) => w.call([{ isIntersecting: visible }])));
const film = () => document.querySelector("video");
const prefer = (...queries) => vi.stubGlobal("matchMedia", (query) => ({ matches: queries.includes(query), addEventListener() {}, removeEventListener() {} }));

beforeEach(() => {
  watchers = [];
  vi.stubGlobal("IntersectionObserver", class {
    constructor(call, { rootMargin }) { this.watcher = { call, margin: rootMargin }; }
    observe() { watchers.push(this.watcher); }
    disconnect() { watchers = watchers.filter((w) => w !== this.watcher); }
  });
  play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("asks for nothing until it is close to the screen", () => {
  render(<ProductFilm />);
  expect(film()).not.toHaveAttribute("poster");
  expect(film().getAttribute("src")).toBeNull();

  show(true, "50% 0px");
  expect(film()).toHaveAttribute("poster", expect.stringContaining("wide"));
  expect(film()).toHaveAttribute("src");
  expect(play).not.toHaveBeenCalled();
});

it("plays while it is seen and rests when it is not", () => {
  render(<ProductFilm />);
  show(true, "50% 0px");
  show(true);
  expect(play).toHaveBeenCalledTimes(1);
  pause.mockClear();
  show(false);
  expect(pause).toHaveBeenCalledTimes(1);
});

it("stays stopped once the visitor stops it", async () => {
  render(<ProductFilm />);
  show(true, "50% 0px");
  show(true);
  await userEvent.click(screen.getByRole("button", { name: "Pause the film" }));
  play.mockClear();
  show(false);
  show(true);
  expect(play).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Play the film" }));
  expect(play).toHaveBeenCalledTimes(1);
});

it("waits for a click when the visitor asked for less movement", async () => {
  prefer("(prefers-reduced-motion: reduce)");
  render(<ProductFilm />);
  show(true, "50% 0px");
  show(true);
  expect(play).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Watch the film, 30 seconds" }));
  expect(play).toHaveBeenCalledTimes(1);
});

it("shows the play button when the browser refuses to start it", async () => {
  play.mockRejectedValue(new DOMException("", "NotAllowedError"));
  render(<ProductFilm />);
  show(true, "50% 0px");
  show(true);
  expect(await screen.findByRole("button", { name: "Watch the film, 30 seconds" })).toBeInTheDocument();
});

it("gives phones the tall film", () => {
  prefer("(max-width: 639px)");
  render(<ProductFilm />);
  show(true, "50% 0px");
  expect(film()).toHaveAttribute("poster", expect.stringContaining("tall"));
});

it("opens full screen, from the start", async () => {
  const open = vi.fn().mockResolvedValue();
  HTMLVideoElement.prototype.requestFullscreen = open;
  render(<ProductFilm />);
  show(true, "50% 0px");
  Object.defineProperty(film(), "currentTime", { value: 12, writable: true });
  await userEvent.click(screen.getByRole("button", { name: "Watch the film full screen" }));
  expect(open).toHaveBeenCalled();
  expect(film().currentTime).toBe(0);

  Object.defineProperty(document, "fullscreenElement", { value: film(), configurable: true });
  fireEvent(film(), new Event("fullscreenchange"));
  expect(film().controls).toBe(true);
  delete document.fullscreenElement;
  fireEvent(film(), new Event("fullscreenchange")); // left again, after stopping it there
  expect(film().controls).toBe(false);
  expect(screen.getByRole("button", { name: "Play the film" })).toBeInTheDocument();
  delete HTMLVideoElement.prototype.requestFullscreen;
});

it("tells its story in words and shows how far it is", () => {
  const { container } = render(<ProductFilm />);
  expect(film()).toHaveAccessibleDescription(/One CV scores 90.*It has no sound\./s);
  Object.defineProperties(film(), { duration: { value: 30 }, currentTime: { value: 15 } });
  fireEvent.timeUpdate(film());
  expect(container.querySelector(".lp-film-part")).toHaveStyle({ transform: "scaleX(0.5)" });
});
