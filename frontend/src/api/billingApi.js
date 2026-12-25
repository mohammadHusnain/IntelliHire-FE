// Company subscription and payments (backend Module16_Payments). Paying happens on Stripe's own pages:
// checkout() and portal() return the Stripe page to send the browser to, and the plan changes only when Stripe
// confirms the payment to the server (so the billing page re-reads the overview after coming back).
import { mapOverview, mapPayment } from "@/lib/billingMap";
import { api } from "./client";

export const billingApi = {
  async overview(opts) {
    return mapOverview(await api.get("/company/billing/", opts));
  },

  /** -> { url, session_id }: Stripe Checkout for `plan` ("pro" | "business"). Company admins only. */
  checkout: (plan) => api.post("/company/billing/checkout/", { plan }),

  /** -> { url }: the Stripe billing portal (change, renew or cancel the plan, card, invoices). Company admins only. */
  portal: () => api.post("/company/billing/portal/"),

  async payments({ page = 1, signal } = {}) {
    const body = await api.get(`/company/billing/payments/?page=${encodeURIComponent(page)}`, { signal });
    return { count: body.count, hasMore: Boolean(body.next), results: body.results.map(mapPayment) };
  },

  /** Leave the app for a Stripe page. Separate so the tests can replace it. */
  redirect(url) {
    if (!/^https:\/\//.test(url || "")) throw new Error("The payment page address is not valid.");
    window.location.assign(url);
  },
};
