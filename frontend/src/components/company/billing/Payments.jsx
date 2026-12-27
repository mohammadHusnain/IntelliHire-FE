import { useState } from "react";
import { Badge, DataTable, EmptyState, Notice, PageState } from "@/components/app/primitives";
import { billingApi } from "@/api/billingApi";
import { useRemote } from "@/hooks/useRemote";
import { formatDate } from "@/lib/candidateStats";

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

const Invoice = ({ url }) => url && <a href={url} target="_blank" rel="noopener noreferrer" className="text-[14px] font-medium text-brand hover:underline">Invoice</a>;

const COLUMNS = [
  { key: "date", label: "Date", className: "whitespace-nowrap text-stone-600", cell: (r) => formatDate(r.date) },
  { key: "reference", label: "Reference", className: "tabular-nums text-ink", cell: (r) => r.reference },
  { key: "plan", label: "Plan", className: "text-stone-600", cell: (r) => r.planName || "—" },
  { key: "amount", label: "Amount", className: "text-right tabular-nums text-ink", cell: (r) => r.amount },
  { key: "status", label: "Status", cell: (r) => <Badge tone={r.tone}>{r.statusLabel}</Badge> },
  { key: "invoice", label: <span className="sr-only">Invoice</span>, className: "text-right", cell: (r) => <Invoice url={r.invoiceUrl} /> },
];

/** Every payment of the subscription, with its invoice. Only a company admin may read them. */
export default function Payments() {
  const [pages, setPages] = useState(1);
  const payments = useRemote((o) => loadPayments(pages, o), [pages]);
  return (
    <section aria-labelledby="payments-heading">
      <h2 id="payments-heading" className="mb-3 text-[16px] font-semibold leading-6 text-ink">Payment history</h2>
      {payments.status === "error" && <Notice tone="danger" className="mb-4" onRetry={payments.reload}>{payments.error.message}</Notice>}
      {!payments.data ? payments.status === "loading" && <PageState title="Loading payments" /> : (
        <DataTable
          columns={COLUMNS}
          rows={payments.data.results}
          rowKey={(r) => r.id}
          empty={<EmptyState title="No payments yet" message="Payments appear here after the first one goes through Stripe." />}
          renderCard={(r) => (
            <div className="surface flex items-start justify-between gap-4 p-4 text-[14px] leading-5">
              <div className="min-w-0">
                <p className="font-medium tabular-nums text-ink">{r.amount}</p>
                <p className="mt-0.5 text-[13px] text-stone-500">{[formatDate(r.date), r.planName].filter(Boolean).join(", ")}</p>
                <p className="text-[13px] tabular-nums text-stone-500">{r.reference}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2"><Badge tone={r.tone}>{r.statusLabel}</Badge><Invoice url={r.invoiceUrl} /></div>
            </div>
          )}
        />
      )}
      {payments.data?.hasMore && <div className="mt-4 flex justify-center"><button type="button" onClick={() => setPages((n) => n + 1)} disabled={payments.status === "loading"} className="btn-secondary">Show more</button></div>}
    </section>
  );
}
