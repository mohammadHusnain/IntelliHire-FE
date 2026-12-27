import { Badge, Card, CardHeader, ProgressBar } from "@/components/app/primitives";
import { usagePercent, usageTone } from "@/lib/billingMap";
import { formatDate } from "@/lib/candidateStats";

function Meter({ label, used, max, hint }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-[14px] leading-5">
        <p className="text-stone-600">{label}</p>
        <p className="tabular-nums text-stone-500"><span className="font-semibold text-ink">{used}</span> of {max.toLocaleString("en-US")}</p>
      </div>
      <ProgressBar value={usagePercent(used, max)} tone={usageTone(used, max)} className="mt-2" />
      {hint && <p className="mt-2 text-[13px] leading-5 text-stone-500">{hint}</p>}
    </div>
  );
}

const term = (plan, sub) => {
  if (plan.isFree) return "No payment needed.";
  if (!sub.periodEnd) return `${plan.price} a month.`;
  return sub.cancelAtPeriodEnd
    ? `Ends on ${formatDate(sub.periodEnd)}. Renew it in the billing portal to keep it.`
    : `${plan.price} a month. Renews on ${formatDate(sub.periodEnd)}.`;
};

/** The plan in force, and how much of it is used. */
export default function CurrentPlan({ plan, subscription: sub, usage }) {
  const jobsFull = usage.activeJobs >= usage.maxActiveJobs;
  const cvsFull = usage.cvAnalyses >= usage.maxCvAnalyses;
  return (
    <Card className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-12">
      <div>
        <CardHeader title="Current plan" subtitle={plan.intendedFor} />
        <p className="mt-4 text-[40px] font-semibold leading-none tracking-[-0.02em] text-ink">{plan.name}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge tone={sub.tone}>{sub.statusLabel}</Badge>
          {sub.cancelAtPeriodEnd && <Badge tone="warning">Cancelled</Badge>}
        </div>
        <p className="mt-3 text-[14px] leading-6 text-stone-600">{term(plan, sub)}</p>
        {sub.planCode !== plan.code && <p className="mt-2 text-[13px] leading-5 text-red-700">The {sub.planCode} subscription is not paid, so the Free plan&apos;s limits apply.</p>}
      </div>
      <div className="space-y-6 border-t border-[var(--line)] pt-6 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0">
        <Meter label="Active jobs" used={usage.activeJobs} max={usage.maxActiveJobs} hint={jobsFull ? "The limit is reached: close a job or upgrade to publish another." : "Open jobs at the same time. Drafts and closed jobs do not count."} />
        <Meter label="CV analyses this month" used={usage.cvAnalyses} max={usage.maxCvAnalyses} hint={usage.resetsAt ? `${cvsFull ? "New CVs wait in the queue until " : "Starts again on "}${formatDate(usage.resetsAt)}.` : ""} />
      </div>
    </Card>
  );
}
