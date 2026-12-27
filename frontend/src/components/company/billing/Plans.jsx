import { Loader2 } from "lucide-react";

/** The plans beside each other, line for line. The next one up is the page's main button. */
export default function Plans({ plans, paid, admin, canBuy, busy, onChoose, onPortal }) {
  const next = plans.findIndex((p) => !p.isFree && !p.isCurrent);
  const action = (p, index) => {
    if (p.isCurrent) return <p className="flex h-[var(--btn-h)] items-center text-[14px] font-medium text-ink">Current plan</p>;
    if (!admin) return null;
    if (paid) return <button type="button" onClick={onPortal} disabled={!canBuy || Boolean(busy)} className="btn-secondary w-full">{p.isFree ? "Cancel in billing portal" : "Switch in billing portal"}</button>;
    if (p.isFree) return null;
    return <button type="button" onClick={() => onChoose(p)} disabled={!canBuy || Boolean(busy)} className={`w-full ${index === next ? "btn-primary" : "btn-secondary"}`}>{busy === p.code && <Loader2 size={16} className="animate-spin" />} Choose {p.name}</button>;
  };
  return (
    <section aria-labelledby="plans-heading">
      <h2 id="plans-heading" className="mb-3 text-[16px] font-semibold leading-6 text-ink">Plans</h2>
      <ul className="surface grid divide-y divide-[var(--line)] overflow-hidden md:grid-cols-3 md:divide-x md:divide-y-0">
        {plans.map((p, index) => (
          <li key={p.code} className={`flex flex-col p-5 sm:p-6 ${p.isCurrent ? "bg-stone-50" : ""}`}>
            <h3 className="text-[16px] font-semibold leading-6 text-ink">{p.name}</h3>
            <p className="text-[13px] leading-5 text-stone-500">{p.intendedFor}</p>
            <p className="mt-4 flex items-baseline gap-1.5"><span className="text-[28px] font-semibold leading-9 tracking-[-0.015em] tabular-nums text-ink">{p.price}</span>{!p.isFree && <span className="text-[14px] text-stone-500">a month</span>}</p>
            <ul className="mt-4 divide-y divide-[var(--line)] border-y border-[var(--line)] text-[14px] leading-5 text-stone-700">
              <li className="py-2.5">Up to {p.maxActiveJobs} active jobs</li>
              <li className="py-2.5">{p.maxCvAnalyses.toLocaleString("en-US")} CV analyses a month</li>
            </ul>
            <div className="mt-auto pt-5">{action(p, index)}</div>
          </li>
        ))}
      </ul>
      {admin && <p className="mt-3 text-[13px] leading-5 text-stone-500">Payment is taken on Stripe&apos;s secure page. IntelliHire never sees or stores card details.</p>}
    </section>
  );
}
