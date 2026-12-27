import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Notice, PageHeader, PageState } from "@/components/app/primitives";
import CompanyBlocked from "@/components/company/CompanyBlocked";
import CurrentPlan from "@/components/company/billing/CurrentPlan";
import Payments from "@/components/company/billing/Payments";
import Plans from "@/components/company/billing/Plans";
import { billingApi } from "@/api/billingApi";
import { isBlocked } from "@/api/companyApi";
import { useRemote } from "@/hooks/useRemote";
import { toast } from "@/store/toastStore";

const POLL_MS = 2000;
const POLL_TRIES = 15; // about 30 seconds for Stripe's confirmation to arrive

/** Company billing: the plan in force, its usage, the plans to choose from and the payment history (real backend). */
export default function CompanyBillingLive({ pollMs = POLL_MS }) {
  const [params, setParams] = useSearchParams();
  const [returned] = useState(() => params.get("checkout")); // "success" | "cancelled" | null, kept after the URL is cleaned
  // Back from Stripe after paying: the plan changes when Stripe's webhook reaches the server, usually within seconds,
  // so the overview is read again every `pollMs` (each try is a new `tries`) until it shows the paid plan.
  const [confirm, setConfirm] = useState(() => (params.get("checkout") === "success" ? { tries: 0 } : null));
  const [busy, setBusy] = useState("");
  const told = useRef(false);

  const overview = useRemote((o) => billingApi.overview(o), [confirm?.tries ?? 0]);
  const data = overview.data;
  const admin = Boolean(data?.canManage);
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

  if (!data) return overview.status === "error" ? <PageState kind="error" title="Couldn't load billing" message={overview.error.message} onRetry={overview.reload} /> : <PageState title="Loading billing" />;

  const { plan, subscription: sub, usage } = data;
  const hasPortal = admin && sub.hasBillingAccount;
  const waiting = confirm && !confirmed;

  return (
    <div>
      <PageHeader
        title="Billing"
        subtitle="Your plan sets how many jobs can be open at once and how many CVs are analysed each month."
        actions={hasPortal && <button type="button" onClick={openPortal} disabled={!data.paymentsReady || Boolean(busy)} className="btn-secondary">{busy === "portal" && <Loader2 size={16} className="animate-spin" />} Manage subscription</button>}
      />
      <div className="space-y-6">
        {waiting && confirm.tries < POLL_TRIES && (
          <Notice busy title="Confirming your payment with Stripe…">The new plan appears here as soon as Stripe confirms it, usually within a few seconds.</Notice>
        )}
        {waiting && confirm.tries >= POLL_TRIES && (
          <Notice tone="warning" title="Stripe has not confirmed the payment yet" action={<button type="button" onClick={() => setConfirm({ tries: 0 })} className="btn-secondary">Check again</button>}>
            If you completed the payment, the plan will change as soon as the confirmation arrives. Nothing is charged twice.
          </Notice>
        )}
        {confirmed && <Notice title={`You are on the ${plan.name} plan`}>Thank you. The new limits apply now.</Notice>}
        {returned === "cancelled" && <Notice title="Checkout was cancelled">Nothing was charged and your plan has not changed.</Notice>}
        {sub.status === "past_due" && (
          <Notice tone="danger" title="The last payment failed" action={hasPortal && <button type="button" onClick={openPortal} disabled={Boolean(busy)} className="btn-primary">Update card</button>}>
            Stripe will try the card again. Update the card in the billing portal to keep the {plan.name} plan.
          </Notice>
        )}
        {admin && !data.paymentsReady && <Notice title="Online payments are not available yet">You can&apos;t buy or change a plan here until they are switched on. Your current plan keeps working.</Notice>}
        {!admin && <Notice title="Only a company admin can change the plan">You can see the plan and how much of it is used.</Notice>}

        <CurrentPlan plan={plan} subscription={sub} usage={usage} />
        <Plans plans={data.plans} paid={sub.isPaid} admin={admin} canBuy={admin && data.paymentsReady} busy={busy} onChoose={choose} onPortal={openPortal} />
        {admin && <Payments />}
      </div>
    </div>
  );
}
