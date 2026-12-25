import { describe, expect, it, vi } from "vitest";
import { hurryTurns, takeTurn } from "./turns";

describe("takeTurn", () => {
  it("runs one job at a time, late ones last, hurried ones first, cancelled ones never", async () => {
    const ran = [];
    let running = 0;
    const job = (name) => async () => {
      expect(++running).toBe(1);
      await new Promise((done) => setTimeout(done, 5));
      running--;
      ran.push(name);
    };
    takeTurn(job("3d"), { late: true });
    takeTurn(job("first"));
    takeTurn(job("second"));
    takeTurn(job("near")).hurry();
    takeTurn(job("gone")).cancel();
    await vi.waitFor(() => expect(ran).toHaveLength(4), 5000);
    expect(ran).toEqual(["near", "first", "second", "3d"]);
  });

  it("goes on after a job that fails", async () => {
    const ran = vi.fn();
    takeTurn(async () => { throw new Error("no"); });
    takeTurn(ran);
    hurryTurns();
    await vi.waitFor(() => expect(ran).toHaveBeenCalled());
  });
});
