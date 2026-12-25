import { Suspense } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { page } from "./page";

const Hello = () => <p>Hello</p>;
const show = (Page) => render(<Suspense fallback={<p>Wait</p>}><Page /></Suspense>);

describe("page", () => {
  it("waits for a screen that is still on its way", async () => {
    show(page(async () => ({ default: Hello })));
    expect(screen.getByText("Wait")).toBeInTheDocument();
    expect(await screen.findByText("Hello")).toBeInTheDocument();
  });

  it("shows a preloaded screen at once, and fetches it only once", async () => {
    const load = vi.fn(async () => ({ default: Hello }));
    const Page = page(load);
    await Promise.all([Page.preload(), Page.preload()]);
    show(Page);
    expect(screen.getByText("Hello")).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("tries again when the network fails, and never throws from a preload", async () => {
    vi.useFakeTimers();
    const load = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ default: Hello });
    const Page = page(load);
    const done = Page.preload();
    await vi.advanceTimersByTimeAsync(900);
    await done;
    vi.useRealTimers();
    await act(async () => show(Page));
    expect(screen.getByText("Hello")).toBeInTheDocument();

    vi.useFakeTimers();
    const dead = page(vi.fn().mockRejectedValue(new Error("offline"))).preload();
    await vi.advanceTimersByTimeAsync(900);
    await expect(dead).resolves.toBeUndefined();
    vi.useRealTimers();
  });
});
