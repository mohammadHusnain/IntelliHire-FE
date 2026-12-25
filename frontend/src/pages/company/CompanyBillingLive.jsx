import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, Check, CreditCard, ExternalLink, FileText, Gauge, Loader2, Lock, Receipt, ShieldCheck, WifiOff } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, PageHeader, ProgressBar } from "@/components/app/primitives";
import Reveal from "@/components/shared/Reveal";
import CompanyBlocked from "@/components/company/CompanyBlocked";
import { billingApi } from "@/api/billingApi";
import { isBlocked } from "@/api/companyApi";
import { useRemote } from "@/hooks/useRemote";
import { usagePercent, usageTone } from "@/lib/billingMap";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";

const POLL_MS = 2000;
const POLL_TRIES = 15; // about 30 seconds for Stripe's confirmation to arrive

function LoadFailed({ error, onRetry }) {
  return (
    <Card className="p-6">
      <div role="alert" className="flex flex-col items-center gap-3 py-6 text-center">
        <WifiOff size={26} className="text-stone-400" />
        <p className="max-w-sm text-[14.5px] text-stone-600">{error?.message || "Couldn't load the billing page."}</p>
        <button type="button" onClick={onRetry} className="btn-secondary">Try again</button>
      </div>
    </Card>
  );
}

function Notice({ tone = "info", icon: Icon, title, children, action }) {
  const tones = {
    info: "border-sky-200 bg-sky-50 text-sky-900",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
    warning: "border-amber-200 bg-amber-50 text-amber-900",
    danger: "border-red-200 bg-red-50 text-red-900",
  };
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`flex flex-col gap-3 rounded-2xl border px-5 py-4 sm:flex-row sm:items-center ${tones[tone]}`}>
      {Icon && <Icon size={20} className="shrink-0" />}
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] font-semibold">{title}</p>
        {children && <p className="mt-0.5 text-[13.5px] opacity-90">{children}</p>}
      </div>
      {action}
    </div>
  );
}

function Meter({ label, used, max, hint }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[13.5px] font-medium text-stone-600">{label}</p>
        <p className="text-[13.5px] tabular-nums text-stone-500"><span className="font-semibold text-ink">{used}</span> of {max}</p>
      </div>
      <ProgressBar value={usagePercent(used, max)} tone={usageTone(used, max)} className="mt-2" />
      {hint && <p className="mt-1.5 text-[12.5px] text-stone-500">{hint}</p>}
    </div>
  );
}

/** Every loaded page of the payment history, in order (a few rows each: re-reading them is cheap and keeps one source). */
async function loadPayments(pages, opts) {
  const results = [];
  let last = { hasMore: false, count: 0 };
  for (let n = 1; n <= pages; n += 1) {
    last = await billingApi.payments({ page: n, ...opts });
    results.push(...last.results);
  }
  return { results, hasMore: last.hasMore, count: last.count };
}

/** Company billing: the plan in force, its usage, the plans to choose from and the payment history (real backend). */
export default function CompanyBillingLive({ pollMs = POLL_MS }) {
  const [params, setParams] = useSearchParams();
  const [returned] = useState(() => params.get("checkout")); // "success" | "cancelled" | null, kept after the URL is cleaned
  // Back from Stripe after paying: the plan changes when Stripe's webhook reaches the server, usually within seconds,
  // so the overview is read again every `pollMs` (each try is a new `tries`) until it shows the paid plan.
  const [confirm, setConfirm] = useState(() => (params.get("checkout") === "success" ? { tries: 0 } : null));
  const [busy, setBusy] = useState("");
  const [pages, setPages] = useState(1);
  const told = useRef(false);

  const overview = useRemote((o) => billingApi.overview(o), [confirm?.tries ?? 0]);
  const data = overview.data;
  const admin = Boolean(data?.canManage);
  const payments = useRemote((o) => (admin ? loadPayments(pages, o) : Promise.resolve(null)), [admin, pages]);
  const rows = payments.data?.results || [];
  const confirmed = Boolean(confirm && data?.subscription.isPaid);

  // Clean ?checkout=… / ?portal=… from the address so a reload does not repeat the message.
  useEffect(() => {
    if (params.has("checkout") || params.has("portal") || params.has("session_id")) setParams({}, { replace: true });
  }, [params, setParams]);

  useEffect(() => {
    if (!confirm || confirmed || overview.status === "loading" || confirm.tries >= POLL_TRIES) return undefined;
    const timer = setTimeout(() => setConfirm((c) => (c ? { tries: c.tries + 1 } : c)), pollMs);
    return () => clearTimeout(timer);
  }, [confirm, confirmed, overview.status, pollMs]);

  useEffect(() => {
    if (confirmed && !told.current) {
      told.current = true;
      toast({ title: "Payment confirmed", message: `Your company is now on the ${data.plan.name} plan.` });
    }
  }, [confirmed, data]);

  if (isBlocked(overview.error)) return <CompanyBlocked onRetry={overview.reload} />;

  const go = async (key, action) => {
    if (busy) return;
    setBusy(key);
    try {
      const { url } = await action();
      billingApi.redirect(url);
    } catch (error) {
      toast({ type: error.status === 409 ? "warning" : "error", title: "Couldn't open Stripe", message: error.message });
      if (error.status === 409) overview.reload();
      setBusy("");
    }
  };
  const choose = (plan) => go(plan.code, () => billingApi.checkout(plan.code));
  const openPortal = () => go("portal", () => billingApi.portal());

  if (overview.status === "error" && !data) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Billing" title={<>Plan and <em>usage</em></>} />
        <LoadFailed error={overview.error} onRetry={overview.reload} />
      </div>
    );
  }
  if (!data) {
    return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-brand" size={26} aria-label="Loading billing" /></div>;
  }

  const { plan, subscription: sub, usage } = data;
  const canBuy = admin && data.paymentsReady;
  const portalButton = admin && sub.hasBillingAccount && (
    <button type="button" onClick={openPortal} disabled={!data.paymentsReady || Boolean(busy)} className="btn-secondary disabled:opacity-50">
      {busy === "portal" ? <Loader2 size={15} className="animate-spin" /> : <ExternalLink size={15} />} Manage subscription
    </button>
  );
  const waiting = confirm && !confirmed;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Billing"
        title={<>Plan and <em>usage</em></>}
        subtitle="Your plan sets how many jobs can be open at once and how many CVs are analysed each month. Payments are handled by Stripe."
        actions={portalButton}
      />

      {waiting && confirm.tries < POLL_TRIES && (
        <Notice icon={Loader2} title="Confirming your payment with Stripe…">The new plan appears here as soon as Stripe confirms it, usually within a few seconds.</Notice>
      )}
      {waiting && confirm.tries >= POLL_TRIES && (
        <Notice
          tone="warning"
          icon={AlertTriangle}
          title="Stripe has not confirmed the payment yet"
          action={<button type="button" onClick={() => setConfirm({ tries: 0 })} className="btn-secondary !h-9 shrink-0">Check again</button>}
        >
          If you completed the payment, the plan will change as soon as the confirmation arrives. Nothing is charged twice.
        </Notice>
      )}
      {confirmed && <Notice tone="success" icon={Check} title={`You are on the ${plan.name} plan`}>Thank you. The new limits apply now.</Notice>}
      {returned === "cancelled" && <Notice icon={CreditCard} title="Checkout was cancelled">Nothing was charged and your plan has not changed.</Notice>}

      {sub.status === "past_due" && (
        <Notice tone="danger" icon={AlertTriangle} title="The last payment failed" action={admin && sub.hasBillingAccount ? <button type="button" onClick={openPortal} disabled={Boolean(busy)} className="btn-primary !h-9 shrink-0">Update card</button> : null}>
          Stripe will try the card again. Update the card in the billing portal to keep the {plan.name} plan.
        </Notice>
      )}
      {admin && !data.paymentsReady && <Notice tone="warning" icon={Lock} title="Online payments are not available yet">{data.paymentsMessage}</Notice>}
      {!admin && <Notice icon={Lock} title="Only a company admin can change the plan">You can see the plan and how much of it is used.</Notice>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Reveal>
          <Card className="h-full p-6">
            <CardHeader icon={ShieldCheck} title="Current plan" subtitle={plan.intendedFor} />
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <p className="font-display text-[34px] font-medium leading-none tracking-[-0.02em] text-ink">{plan.name}</p>
              <Badge tone={sub.tone}>{sub.statusLabel}</Badge>
              {sub.cancelAtPeriodEnd && <Badge tone="warning">Cancelled</Badge>}
            </div>
            <p className="mt-3 text-[14px] text-stone-600">
              {plan.isFree
                ? "No payment needed."
                : sub.periodEnd
                  ? sub.cancelAtPeriodEnd
                    ? `Ends on ${formatDate(sub.periodEnd)}. Renew it in the billing portal to keep it.`
                    : `${plan.price} a month. Renews on ${formatDate(sub.periodEnd)}.`
                  : `${plan.price} a month.`}
            </p>
            {sub.planCode !== plan.code && <p className="mt-2 text-[13px] text-red-600">The {sub.planCode} subscription is not paid, so the Free plan's limits apply.</p>}
          </Card>
        </Reveal>

        <Reveal delay={60}>
          <Card className="h-full p-6">
            <CardHeader icon={Gauge} title="Usage" subtitle="What the plan allows and what is used now" />
            <div className="mt-5 space-y-5">
              <Meter label="Active jobs" used={usage.activeJobs} max={usage.maxActiveJobs} hint={usage.activeJobs >= usage.maxActiveJobs ? "The limit is reached: close a job or upgrade to publish another." : "Open jobs at the same time. Drafts and closed jobs do not count."} />
              <Meter label="CV analyses this month" used={usage.cvAnalyses} max={usage.maxCvAnalyses} hint={usage.resetsAt ? `${usage.cvAnalyses >= usage.maxCvAnalyses ? "New CVs wait in the queue until " : "Starts again on "}${formatDate(usage.resetsAt)}.` : ""} />
            </div>
          </Card>
        </Reveal>
      </div>

      <Reveal delay={90}>
        <section aria-labelledby="plans-heading">
          <h2 id="plans-heading" className="mb-3 text-[15px] font-semibold text-ink">Plans</h2>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {data.plans.map((p) => {
              let action = null;
              if (p.isCurrent) action = <span className="btn-secondary pointer-events-none !h-10 w-full justify-center opacity-70"><Check size={15} /> Current plan</span>;
              else if (!admin) action = null;
              else if (sub.isPaid) action = <button type="button" onClick={openPortal} disabled={!canBuy || Boolean(busy)} className="btn-secondary !h-10 w-full justify-center disabled:opacity-50">{p.isFree ? "Cancel in billing portal" : "Switch in billing portal"}</button>;
              else if (!p.isFree) action = (
                <button type="button" onClick={() => choose(p)} disabled={!canBuy || Boolean(busy)} className="btn-primary !h-10 w-full justify-center disabled:opacity-50">
                  {busy === p.code ? <Loader2 size={15} className="animate-spin" /> : <CreditCard size={15} />} Choose {p.name}
                </button>
              );
              return (
                <li key={p.code}>
                  <Card className={`flex h-full flex-col p-6 ${p.isCurrent ? "ring-2 ring-brand" : ""}`}>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[17px] font-semibold text-ink">{p.name}</h3>
                      {p.isCurrent && <Badge tone="brand">Your plan</Badge>}
                    </div>
                    <p className="mt-1 text-[13px] text-stone-500">{p.intendedFor}</p>
                    <p className="mt-4 font-display text-[30px] font-medium leading-none text-ink">
                      {p.price}
                      {!p.isFree && <span className="ml-1 text-[14px] font-normal text-stone-500">/ month</span>}
                    </p>
                    <ul className="mt-4 flex-1 space-y-2 text-[13.5px] text-stone-600">
                      <li className="flex items-center gap-2"><Check size={14} className="text-emerald-600" /> Up to {p.maxActiveJobs} active jobs</li>
                      <li className="flex items-center gap-2"><Check size={14} className="text-emerald-600" /> {p.maxCvAnalyses.toLocaleString("en-US")} CV analyses a month</li>
                    </ul>
                    {action && <div className="mt-5">{action}</div>}
                  </Card>
                </li>
              );
            })}
          </ul>
          {admin && <p className="mt-3 text-[12.5px] text-stone-500">Payment is taken on Stripe&apos;s secure page. Intelli-Hire never sees or stores card details.</p>}
        </section>
      </Reveal>

      {admin && (
        <Reveal delay={120}>
          <Card className="p-6">
            <CardHeader icon={Receipt} title="Payment history" subtitle="Every payment of the subscription, with its invoice" />
            {payments.status === "error" && !rows.length ? (
              <LoadFailed error={payments.error} onRetry={payments.reload} />
            ) : payments.status === "loading" && !rows.length ? (
              <div className="flex justify-center py-10"><Loader2 className="animate-spin text-brand" size={22} aria-label="Loading payments" /></div>
            ) : !rows.length ? (
              <EmptyState icon={FileText} title="No payments yet" message="Payments appear here after the first one goes through Stripe." className="mt-4" />
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-[13.5px]">
                  <thead className="text-[12px] uppercase tracking-wide text-stone-400">
                    <tr><th className="py-2 font-medium">Date</th><th className="py-2 font-medium">Reference</th><th className="py-2 font-medium">Plan</th><th className="py-2 font-medium">Amount</th><th className="py-2 font-medium">Status</th><th className="py-2"><span className="sr-only">Invoice</span></th></tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td className="py-3 text-stone-600">{formatDate(r.date)}</td>
                        <td className="py-3 text-[12.5px] tabular-nums text-ink">{r.reference}</td>
                        <td className="py-3 text-stone-600">{r.planName || "—"}</td>
                        <td className="py-3 tabular-nums text-ink">{r.amount}</td>
                        <td className="py-3"><Badge tone={r.tone}>{r.statusLabel}</Badge></td>
                        <td className="py-3 text-right">
                          {r.invoiceUrl && <a href={r.invoiceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[12.5px] font-medium text-brand hover:underline">Invoice <ExternalLink size={12} /></a>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {payments.data?.hasMore && (
                  <div className="mt-4 flex justify-center">
                    <button type="button" onClick={() => setPages((n) => n + 1)} disabled={payments.status === "loading"} className="btn-secondary disabled:opacity-50">Show more</button>
                  </div>
                )}
              </div>
            )}
          </Card>
        </Reveal>
      )}
    </div>
  );
}
