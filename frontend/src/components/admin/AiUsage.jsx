// What the AI models were asked to do (Module 13 §13.2): calls, failures, tokens and average time, from the request log.
import { useState } from "react";
import { Card, CardHeader, DataTable, EmptyState, Fold, Notice, PageState, Select, StatStrip, StatTile, TrendChart } from "@/components/app/primitives";
import { DateRange, RefreshButton } from "@/components/admin/platformParts";
import { platformAdminApi } from "@/api/platformAdminApi";
import { useRemote } from "@/hooks/useRemote";
import { callsPerDay, eventTypeLabel, usageTotals } from "@/lib/platformMap";
import { formatDate } from "@/lib/candidateStats";

const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const number = (value) => value.toLocaleString("en-US");
const right = "text-right tabular-nums";

const FIGURES = [
  { key: "calls", label: "Calls", className: right, cell: (row) => number(row.calls ?? 0) },
  { key: "failures", label: "Failed", className: right, cell: (row) => <span className={row.failures ? "font-medium text-red-700" : ""}>{row.failures ?? 0}</span> },
  { key: "tokens", label: "Tokens", className: right, cell: (row) => number(row.tokens) },
  { key: "latency", label: "Average time", className: right, cell: (row) => `${row.latency} ms` },
];
const feature = { key: "feature", label: "Feature", cell: (row) => <span className="font-medium text-ink">{eventTypeLabel(row.feature)}</span> };
const day = { key: "day", label: "Day", cell: (row) => <span className="whitespace-nowrap text-stone-600">{formatDate(row.day)}</span> };

/** The figures of one row on a phone. */
function UsageCard({ row, title }) {
  return (
    <div className="surface p-4 text-[14px] leading-5">
      <p className="flex justify-between gap-3 font-medium text-ink">{title} <span className="tabular-nums">{number(row.calls ?? 0)} {row.calls === 1 ? "call" : "calls"}</span></p>
      <p className="mt-1 text-[13px] text-stone-500">{row.failures ?? 0} failed, {number(row.tokens)} tokens, {row.latency} ms</p>
    </div>
  );
}

export default function AiUsage() {
  const [from, setFrom] = useState(daysAgo(29));
  const [to, setTo] = useState(daysAgo(0));
  const [only, setOnly] = useState("");
  const [version, setVersion] = useState(0);
  const report = useRemote((o) => platformAdminApi.aiUsage({ from, to, feature: only.trim() }, o), [from, to, only, version]);

  const rows = report.data?.results || report.data || [];
  const { all, features } = usageTotals(rows);
  const days = rows.map((row) => ({ ...row, tokens: (row.prompt_tokens ?? 0) + (row.completion_tokens ?? 0), latency: row.average_latency_ms ?? 0 }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} limited />
        <Select label="Feature" value={only} onChange={setOnly} options={[{ value: "", label: "Every feature" }, ...[...new Set(rows.map((row) => row.feature))].map((name) => ({ value: name, label: eventTypeLabel(name) }))]} className="min-w-0 flex-1 sm:w-52 sm:flex-none" />
        <RefreshButton label="Refresh the report" onClick={() => setVersion((v) => v + 1)} />
      </div>
      {from > to && <Notice tone="danger">The start date is after the end date, so nothing can match.</Notice>}
      {report.status === "error" && <Notice tone="danger" title={report.error.message} onRetry={report.reload} />}

      {!report.data ? (
        report.status !== "error" && <PageState title="Loading the AI usage report" />
      ) : rows.length === 0 ? (
        <EmptyState title="No AI calls in this range" message="Nothing was asked of a model between these dates, so there is nothing to report." />
      ) : (
        <>
          <StatStrip>
            <StatTile label="Calls" value={number(all.calls)} />
            <StatTile label="Failed" value={number(all.failures)} hint={all.calls ? `${Math.round((all.failures / all.calls) * 100)}% of calls` : undefined} />
            <StatTile label="Tokens" value={number(all.tokens)} />
            <StatTile label="Average time" value={all.latency} suffix=" ms" />
          </StatStrip>
          <Card className="p-5 sm:p-6">
            <CardHeader title="Calls per day" />
            <TrendChart points={callsPerDay(rows, from, to).map((p) => ({ label: formatDate(p.day, { day: "numeric", month: "short" }), value: p.calls, sub: formatDate(p.day) }))} height={240} max={Infinity} />
          </Card>
          <section>
            <h2 className="mb-3 text-[16px] font-semibold leading-6 text-ink">By feature</h2>
            <DataTable columns={[feature, ...FIGURES]} rows={features} rowKey={(row) => row.feature} renderCard={(row) => <UsageCard row={row} title={eventTypeLabel(row.feature)} />} />
          </section>
          <Fold title="Day by day" hint="Each feature on each day, straight from the request log" lazy>
            <DataTable columns={[day, feature, ...FIGURES]} rows={days} rowKey={(row) => `${row.day} ${row.feature}`} renderCard={(row) => <UsageCard row={row} title={`${eventTypeLabel(row.feature)}, ${formatDate(row.day)}`} />} />
          </Fold>
        </>
      )}
    </div>
  );
}
