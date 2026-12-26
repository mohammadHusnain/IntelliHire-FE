// The insights of one evaluated interview: the KPI scores (0 to 10, each with its evidence), the summary,
// strengths, areas to improve and recommendations. Shared by the practice report (written to the candidate)
// and the company's interview panels (written for the hiring team). The numbers come from the server.
import { Card, CardHeader, ScoreRuler } from "@/components/app/primitives";
import { metricLabel } from "@/lib/interviewMetrics";

export function MetricBars({ metrics }) {
  const rows = Object.entries(metrics || {});
  if (rows.length === 0) return null;
  return (
    <ul className="space-y-5">
      {rows.map(([key, item]) => (
        <li key={key}>
          <div className="flex items-baseline justify-between gap-3 text-[14px]">
            <span className="font-medium text-ink">{metricLabel(key)}</span>
            <span className="tabular-nums text-stone-600">{Number(item.score).toFixed(1)} / 10</span>
          </div>
          <ScoreRuler value={Number(item.score)} max={10} className="mt-2" />
          {item.comment && <p className="mt-2 text-[13px] leading-5 text-stone-500">{item.comment}</p>}
        </li>
      ))}
    </ul>
  );
}

function List({ title, items }) {
  if (!items?.length) return null;
  return (
    <div>
      <p className="text-[14px] font-medium text-ink">{title}</p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[14px] leading-6 text-stone-600">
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
          {report.summary && <p className="text-[14px] leading-6 text-stone-700">{report.summary}</p>}
          <List title="Strengths" items={report.strengths} />
          <List title={forCandidate ? "To improve" : "Weaknesses"} items={report.weaknesses} />
          <List title="Recommendations" items={report.recommendations} />
          <List title="What to practise" items={report.suggestions} />
        </Card>
      )}
    </div>
  );
}
