import { describe, expect, it } from "vitest";
import { server } from "@/test/server";
import { apiBilling, json, paged, route } from "@/test/fixtures";
import { setTokens } from "@/api/tokenStorage";
import { billingApi } from "./billingApi";

const signedIn = () => setTokens({ access: "a", refresh: "r" });

describe("billingApi", () => {
  it("reads the overview", async () => {
    signedIn();
    server.use(route.get("/company/billing/", () => json(apiBilling())));
    const o = await billingApi.overview();
    expect(o.plan.code).toBe("free");
    expect(o.plans).toHaveLength(3);
  });

  it("starts a checkout for a plan and opens the portal", async () => {
    signedIn();
    let body;
    server.use(
      route.post("/company/billing/checkout/", async ({ request }) => ((body = await request.json()), json({ url: "https://checkout.stripe.com/c/pay/cs_test_1", session_id: "cs_test_1" }))),
      route.post("/company/billing/portal/", () => json({ url: "https://billing.stripe.com/p/session/1" })),
    );
    expect(await billingApi.checkout("pro")).toEqual({ url: "https://checkout.stripe.com/c/pay/cs_test_1", session_id: "cs_test_1" });
    expect(body).toEqual({ plan: "pro" });
    expect((await billingApi.portal()).url).toBe("https://billing.stripe.com/p/session/1");
  });

  it("surfaces the server's refusal with its code", async () => {
    signedIn();
    server.use(route.post("/company/billing/checkout/", () => json({ detail: "Online payments are not set up on this server yet.", code: "payments_not_configured" }, 503)));
    await expect(billingApi.checkout("pro")).rejects.toMatchObject({ status: 503, code: "payments_not_configured" });
  });

  it("reads a page of the payment history", async () => {
    signedIn();
    let url;
    server.use(route.get("/company/billing/payments/", ({ request }) => ((url = new URL(request.url)), paged([{ id: "p1", reference: "INV-1", status: "paid", amount_cents: 2900, currency: "usd", created_at: "2026-12-01T09:00:00Z" }], { next: "x" }))));
    const page = await billingApi.payments({ page: 2 });
    expect(url.searchParams.get("page")).toBe("2");
    expect(page).toMatchObject({ count: 1, hasMore: true, results: [{ reference: "INV-1", amount: "$29" }] });
  });

  it("only leaves for an https address", () => {
    expect(() => billingApi.redirect("javascript:alert(1)")).toThrow();
    expect(() => billingApi.redirect("")).toThrow();
  });
});
