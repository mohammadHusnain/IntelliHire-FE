// The insights of one evaluated interview, for the hiring team: the KPI scores (0 to 10, each with its evidence), the summary,
// strengths, areas to improve and recommendations. The numbers come from the server. The candidate's own practice report
// shares only the KPI rulers.
import { Card, CardHeader, ScoreRow } from "@/components/app/primitives";
import { metricLabel } from "@/lib/interviewMetrics";

export function MetricBars({ metrics }) {
  const rows = Object.entries(metrics || {});
  if (rows.length === 0) return null;
  return (
    <ul className="space-y-5">
      {rows.map(([key, item]) => (
        <ScoreRow key={key} label={metricLabel(key)} value={Number(item.score)} max={10} text={`${Number(item.score).toFixed(1)} / 10`} note={item.comment} />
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

export default function InterviewInsights({ report }) {
  if (!report) return null;
  const hasMetrics = Object.keys(report.metrics || {}).length > 0;
  return (
    <div className="space-y-4">
      {hasMetrics && (
        <Card className="p-5">
          <CardHeader title="Interview KPIs" subtitle="Scored by AI from the full transcript, the role and the CV. A person decides." />
          <div className="mt-4"><MetricBars metrics={report.metrics} /></div>
        </Card>
      )}
      {(report.summary || report.strengths?.length || report.weaknesses?.length || report.recommendations?.length) && (
        <Card className="space-y-4 p-5">
          <CardHeader title="Insights" />
          {report.summary && <p className="text-[14px] leading-6 text-stone-700">{report.summary}</p>}
          <List title="Strengths" items={report.strengths} />
          <List title="Weaknesses" items={report.weaknesses} />
          <List title="Recommendations" items={report.recommendations} />
          <List title="What to practise" items={report.suggestions} />
        </Card>
      )}
    </div>
  );
}
