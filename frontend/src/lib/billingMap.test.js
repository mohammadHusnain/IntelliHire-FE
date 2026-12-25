import { describe, expect, it } from "vitest";
import { apiBilling } from "@/test/fixtures";
import { formatMoney, mapOverview, mapPayment, usagePercent, usageTone } from "./billingMap";

describe("billingMap", () => {
  it("formats money from cents", () => {
    expect(formatMoney(2900, "usd")).toBe("$29");
    expect(formatMoney(2950, "usd")).toBe("$29.50");
    expect(formatMoney(0)).toBe("$0");
    expect(formatMoney(150000, "pkr")).toMatch(/1,500/);
  });

  it("maps the overview", () => {
    const o = mapOverview(apiBilling());
    expect(o).toMatchObject({ paymentsReady: true, canManage: true, plan: { code: "free", isFree: true, price: "Free" } });
    expect(o.subscription).toMatchObject({ status: "active", statusLabel: "Active", tone: "success", isPaid: false, hasBillingAccount: false });
    expect(o.usage).toEqual({ activeJobs: 1, maxActiveJobs: 2, cvAnalyses: 12, maxCvAnalyses: 50, resetsAt: "2027-01-01T00:00:00Z" });
    expect(o.plans.map((p) => [p.code, p.price, p.isCurrent])).toEqual([["free", "Free", true], ["pro", "$29", false], ["business", "$99", false]]);
  });

  it("labels a failed renewal and an unknown status", () => {
    expect(mapOverview(apiBilling({ subscription: { status: "past_due" } })).subscription).toMatchObject({ statusLabel: "Past due", tone: "danger" });
    expect(mapOverview(apiBilling({ subscription: { status: "new_one", status_label: "New one" } })).subscription).toMatchObject({ statusLabel: "New one", tone: "neutral" });
  });

  it("maps a payment and drops an invoice link that is not https", () => {
    const row = { id: "p1", reference: "INV-1", plan_name: "Pro", status: "paid", amount_cents: 2900, currency: "usd", paid_at: "2026-12-01T10:00:00Z", created_at: "2026-12-01T09:00:00Z", hosted_invoice_url: "https://invoice.stripe.com/i/1" };
    expect(mapPayment(row)).toMatchObject({ reference: "INV-1", amount: "$29", statusLabel: "Paid", tone: "success", date: "2026-12-01T10:00:00Z", invoiceUrl: "https://invoice.stripe.com/i/1" });
    expect(mapPayment({ ...row, status: "failed", paid_at: null, hosted_invoice_url: "javascript:alert(1)" })).toMatchObject({ statusLabel: "Failed", date: "2026-12-01T09:00:00Z", invoiceUrl: "" });
  });

  it("measures usage against the limit", () => {
    expect(usagePercent(1, 2)).toBe(50);
    expect(usagePercent(9, 2)).toBe(100);
    expect(usagePercent(3, 0)).toBe(0);
    expect(usageTone(1, 10)).toBe("bg-brand");
    expect(usageTone(8, 10)).toBe("bg-amber-500");
    expect(usageTone(10, 10)).toBe("bg-red-500");
  });
});
