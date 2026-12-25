// The insights of one evaluated interview: the KPI scores (0 to 10, each with its evidence), the summary,
// strengths, areas to improve and recommendations. Shared by the practice report (written to the candidate)
// and the company's interview panels (written for the hiring team). The numbers come from the server.
import { Card, CardHeader, ProgressBar } from "@/components/app/primitives";
import { metricLabel } from "@/lib/interviewMetrics";

const toneFor = (score) => (score >= 7 ? "bg-emerald-500" : score >= 5 ? "bg-amber-500" : "bg-red-500");

export function MetricBars({ metrics }) {
  const rows = Object.entries(metrics || {});
  if (rows.length === 0) return null;
  return (
    <ul className="space-y-3.5">
      {rows.map(([key, item]) => (
        <li key={key}>
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="font-semibold text-ink">{metricLabel(key)}</span>
            <span className="tabular-nums text-stone-600">{Number(item.score).toFixed(1)} / 10</span>
          </div>
          <ProgressBar value={Number(item.score) * 10} tone={toneFor(Number(item.score))} className="mt-1.5" />
          {item.comment && <p className="mt-1.5 text-[12.5px] leading-relaxed text-stone-500">{item.comment}</p>}
        </li>
      ))}
    </ul>
  );
}

function List({ title, items }) {
  if (!items?.length) return null;
  return (
    <div>
      <p className="text-[12px] font-semibold uppercase tracking-wide text-stone-500">{title}</p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-stone-700">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  );
}

/** `audience` changes only the headings: "candidate" speaks to the candidate, "hr" to the hiring team. */
export default function InterviewInsights({ report, audience = "hr" }) {
  if (!report) return null;
  const forCandidate = audience === "candidate";
  const hasMetrics = Object.keys(report.metrics || {}).length > 0;
  return (
    <div className="space-y-4">
      {hasMetrics && (
        <Card className="p-5">
          <CardHeader title="Interview KPIs" subtitle={forCandidate ? "How you did on each area, 0 to 10, with the evidence." : "Scored by AI from the full transcript, the role and the CV. A person decides."} />
          <div className="mt-4"><MetricBars metrics={report.metrics} /></div>
        </Card>
      )}
      {(report.summary || report.strengths?.length || report.weaknesses?.length || report.recommendations?.length) && (
        <Card className="space-y-4 p-5">
          <CardHeader title={forCandidate ? "Your feedback" : "Insights"} />
          {report.summary && <p className="text-[13.5px] leading-relaxed text-stone-700">{report.summary}</p>}
          <List title="Strengths" items={report.strengths} />
          <List title={forCandidate ? "To improve" : "Weaknesses"} items={report.weaknesses} />
          <List title="Recommendations" items={report.recommendations} />
          <List title="What to practise" items={report.suggestions} />
        </Card>
      )}
    </div>
  );
}
