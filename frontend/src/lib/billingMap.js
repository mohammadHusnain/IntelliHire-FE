// Subscriptions and payments (backend Module16_Payments): server data <-> the billing page.
// Money arrives in cents with an ISO currency; dates as ISO strings.

export const SUBSCRIPTION_STATUS = {
  active: { label: "Active", tone: "success" },
  trialing: { label: "Trial", tone: "brand" },
  past_due: { label: "Past due", tone: "danger" },
  unpaid: { label: "Unpaid", tone: "danger" },
  incomplete: { label: "Waiting for payment", tone: "warning" },
  paused: { label: "Paused", tone: "neutral" },
};

export const PAYMENT_STATUS = {
  paid: { label: "Paid", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
};

/** 2900 "usd" -> "$29"; 2950 -> "$29.50". */
export function formatMoney(cents, currency = "usd") {
  const amount = (Number(cents) || 0) / 100;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: String(currency || "usd").toUpperCase(), minimumFractionDigits: amount % 1 ? 2 : 0 }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${String(currency).toUpperCase()}`;
  }
}

export const mapPlan = (p) => ({
  code: p.code,
  name: p.name,
  intendedFor: p.intended_for || "",
  priceCents: p.price_cents,
  currency: p.currency,
  price: p.price_cents ? formatMoney(p.price_cents, p.currency) : "Free",
  isFree: !p.price_cents,
  maxActiveJobs: p.max_active_jobs,
  maxCvAnalyses: p.max_cv_analyses_per_month,
  isCurrent: Boolean(p.is_current),
});

export function mapOverview(b) {
  const s = b.subscription || {};
  const status = SUBSCRIPTION_STATUS[s.status] || { label: s.status_label || s.status, tone: "neutral" };
  return {
    paymentsReady: Boolean(b.payments_ready),
    paymentsMessage: b.payments_message || "",
    canManage: Boolean(b.can_manage),
    plan: mapPlan(b.plan),
    subscription: {
      planCode: s.plan,
      status: s.status,
      statusLabel: status.label,
      tone: status.tone,
      isPaid: Boolean(s.is_paid),
      hasBillingAccount: Boolean(s.has_billing_account),
      periodEnd: s.current_period_end || null,
      cancelAtPeriodEnd: Boolean(s.cancel_at_period_end),
    },
    usage: {
      activeJobs: b.usage?.active_jobs ?? 0,
      maxActiveJobs: b.usage?.max_active_jobs ?? 0,
      cvAnalyses: b.usage?.cv_analyses_this_month ?? 0,
      maxCvAnalyses: b.usage?.max_cv_analyses_per_month ?? 0,
      resetsAt: b.usage?.month_resets_at || null,
    },
    plans: (b.plans || []).map(mapPlan),
  };
}

export function mapPayment(p) {
  const status = PAYMENT_STATUS[p.status] || { label: p.status, tone: "neutral" };
  return {
    id: p.id,
    reference: p.reference,
    planName: p.plan_name || "",
    status: p.status,
    statusLabel: status.label,
    tone: status.tone,
    amount: formatMoney(p.amount_cents, p.currency),
    date: p.paid_at || p.created_at,
    periodStart: p.period_start || null,
    periodEnd: p.period_end || null,
    invoiceUrl: /^https:\/\//.test(p.hosted_invoice_url || "") ? p.hosted_invoice_url : "",
  };
}

/** Share of a limit in use, 0-100. */
export const usagePercent = (used, max) => (max > 0 ? Math.min(100, Math.round((used * 100) / max)) : 0);

/** Bar colour: brand, amber from 80%, red at the limit. */
export const usageTone = (used, max) => (max > 0 && used >= max ? "bg-red-500" : max > 0 && used / max >= 0.8 ? "bg-amber-500" : "bg-brand");
