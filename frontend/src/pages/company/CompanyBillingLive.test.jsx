import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { server } from "@/test/server";
import { apiBilling, detail, json, paged, route } from "@/test/fixtures";
import { setTokens } from "@/api/tokenStorage";
import { billingApi } from "@/api/billingApi";
import { useAuthStore } from "@/store/authStore";
import { useToastStore } from "@/store/toastStore";
import CompanyBillingLive from "./CompanyBillingLive";

const toasts = () => useToastStore.getState().toasts.map((t) => t.title);
const paid = (overrides = {}) =>
  apiBilling({
    plan: { code: "pro", name: "Pro", intended_for: "Small and medium companies", price_cents: 2900, currency: "usd", max_active_jobs: 10, max_cv_analyses_per_month: 500 },
    subscription: { plan: "pro", status: "active", status_label: "Active", is_paid: true, has_billing_account: true, current_period_end: "2027-01-25T10:00:00Z", cancel_at_period_end: false },
    plans: apiBilling().plans.map((p) => ({ ...p, is_current: p.code === "pro" })),
    ...overrides,
  });
const payment = (overrides = {}) => ({
  id: "p1", reference: "ABCD-0001", plan_name: "Pro", status: "paid", amount_cents: 2900, currency: "usd", billing_reason: "subscription_create",
  period_start: null, period_end: null, paid_at: "2026-12-25T10:00:00Z", created_at: "2026-12-25T10:00:00Z", hosted_invoice_url: "https://invoice.stripe.com/i/1", ...overrides,
});

function mount({ overview = apiBilling(), payments = [], handlers = [], url = "/company/billing", props = {} } = {}) {
  setTokens({ access: "a", refresh: "r" });
  useAuthStore.setState({ isAuthenticated: true, isInitialized: true, user: { id: "u1", role: "company", status: "active", name: "Ali Khan", email: "ali@acme.example", memberRole: "admin", companyStatus: "approved" } });
  server.use(...handlers, route.get("/company/billing/", () => json(typeof overview === "function" ? overview() : overview)), route.get("/company/billing/payments/", () => paged(payments)));
  return render(<MemoryRouter initialEntries={[url]}><CompanyBillingLive {...props} /></MemoryRouter>);
}

afterEach(() => vi.restoreAllMocks());

describe("CompanyBillingLive", () => {
  it("shows the plan in force, its usage and the plans to choose from", async () => {
    mount();
    expect(await screen.findByText("No payment needed.")).toBeInTheDocument();
    expect(screen.getAllByText("Current plan")).toHaveLength(2); // the card's title, and the Free plan's (inactive) button
    expect(screen.getByText("Active jobs")).toBeInTheDocument();
    expect(screen.getByText("CV analyses this month")).toBeInTheDocument();
    const plans = within(screen.getByRole("region", { name: "Plans" }));
    expect(plans.getByText("$29")).toBeInTheDocument();
    expect(plans.getByText("Up to 50 active jobs")).toBeInTheDocument();
    expect(plans.getByText("5,000 CV analyses a month")).toBeInTheDocument();
    expect(plans.getByRole("button", { name: /choose pro/i })).toBeEnabled();
    expect(await screen.findByText("No payments yet")).toBeInTheDocument();
  });

  it("sends the admin to Stripe Checkout for the chosen plan", async () => {
    let body;
    const redirect = vi.spyOn(billingApi, "redirect").mockImplementation(() => {});
    mount({ handlers: [route.post("/company/billing/checkout/", async ({ request }) => ((body = await request.json()), json({ url: "https://checkout.stripe.com/c/pay/cs_test_1", session_id: "cs_test_1" })))] });
    await userEvent.setup().click(await screen.findByRole("button", { name: /choose business/i }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/cs_test_1"));
    expect(body).toEqual({ plan: "business" });
  });

  it("explains when Stripe is not set up and disables buying", async () => {
    mount({ overview: apiBilling({ payments_ready: false, payments_message: "Online payments are not set up on this server yet (STRIPE_SECRET_KEY is empty)." }) });
    expect(await screen.findByText("Online payments are not available yet")).toBeInTheDocument();
    expect(screen.queryByText(/STRIPE_SECRET_KEY/)).not.toBeInTheDocument(); // the server's own wording is for its owner, not for a company
    expect(screen.getByRole("button", { name: /choose pro/i })).toBeDisabled();
  });

  it("shows a refused checkout as a message", async () => {
    vi.spyOn(billingApi, "redirect").mockImplementation(() => {});
    mount({ handlers: [route.post("/company/billing/checkout/", () => detail(409, "The company already has the Pro plan. Change or cancel it in the billing portal.", "already_subscribed"))] });
    await userEvent.setup().click(await screen.findByRole("button", { name: /choose pro/i }));
    await waitFor(() => expect(toasts()).toContain("Couldn't open Stripe"));
    expect(billingApi.redirect).not.toHaveBeenCalled();
  });

  it("is read-only for someone who is not a company admin and never asks for payments", async () => {
    let asked = false;
    mount({ overview: apiBilling({ can_manage: false }), handlers: [route.get("/company/billing/payments/", () => ((asked = true), detail(403, "Unauthorized access.", "permission_denied")))] });
    expect(await screen.findByText("Only a company admin can change the plan")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /choose/i })).not.toBeInTheDocument();
    expect(screen.queryByText("Payment history")).not.toBeInTheDocument();
    expect(asked).toBe(false);
  });

  it("opens the billing portal for a paying company and lists its payments", async () => {
    const redirect = vi.spyOn(billingApi, "redirect").mockImplementation(() => {});
    mount({ overview: paid(), payments: [payment(), payment({ id: "p2", reference: "ABCD-0002", status: "failed", paid_at: null, hosted_invoice_url: "" })], handlers: [route.post("/company/billing/portal/", () => json({ url: "https://billing.stripe.com/p/session/1" }))] });
    expect(await screen.findByText(/Renews on/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /switch in billing portal/i })).toBeInTheDocument();
    const table = within(await screen.findByRole("table"));
    expect(table.getByText("ABCD-0001")).toBeInTheDocument();
    expect(table.getByText("Failed")).toBeInTheDocument();
    expect(table.getAllByRole("link", { name: /invoice/i })).toHaveLength(1);
    await userEvent.setup().click(screen.getByRole("button", { name: /manage subscription/i }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith("https://billing.stripe.com/p/session/1"));
  });

  it("warns when the last renewal failed", async () => {
    mount({ overview: paid({ subscription: { ...paid().subscription, status: "past_due", status_label: "Past due" } }) });
    expect(await screen.findByText("The last payment failed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /update card/i })).toBeInTheDocument();
  });

  it("shows that a cancelled plan ends at the end of the period", async () => {
    mount({ overview: paid({ subscription: { ...paid().subscription, cancel_at_period_end: true } }) });
    expect(await screen.findByText(/Ends on/)).toBeInTheDocument();
    expect(screen.getByText("Cancelled")).toBeInTheDocument();
  });

  it("after paying it waits for Stripe's confirmation, then shows the new plan", async () => {
    let reads = 0;
    mount({ url: "/company/billing?checkout=success&session_id=cs_test_1", props: { pollMs: 5 }, overview: () => ((reads += 1), reads < 3 ? apiBilling() : paid()) });
    expect(await screen.findByText("Confirming your payment with Stripe…")).toBeInTheDocument();
    expect(await screen.findByText("You are on the Pro plan")).toBeInTheDocument();
    await waitFor(() => expect(toasts()).toContain("Payment confirmed"));
    expect(reads).toBeGreaterThanOrEqual(3);
  });

  it("says nothing changed when checkout was cancelled", async () => {
    mount({ url: "/company/billing?checkout=cancelled" });
    expect(await screen.findByText("Checkout was cancelled")).toBeInTheDocument();
    expect(screen.getByText("Nothing was charged and your plan has not changed.")).toBeInTheDocument();
  });
});
