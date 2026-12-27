// The insights of one evaluated interview, for the hiring team: the KPI scores (0 to 10, each with its evidence), the summary,
// strengths, areas to improve and recommendations. The numbers come from the server. The candidate's own practice report
// shares only the KPI rulers.
import { ScoreRow } from "@/components/app/primitives";
import { metricLabel } from "@/lib/interviewMetrics";

export function MetricBars({ metrics, className = "space-y-5" }) {
  const rows = Object.entries(metrics || {});
  if (rows.length === 0) return null;
  return (
    <ul className={className}>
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
      <p className="text-[13px] font-medium leading-5 text-ink">{title}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-[14px] leading-6 text-stone-600">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  );
}

export default function InterviewInsights({ report }) {
  if (!report) return null;
  const hasMetrics = Object.keys(report.metrics || {}).length > 0;
  return (
    <div className="space-y-5">
      {report.summary && <p className="text-[14px] leading-6 text-stone-700">{report.summary}</p>}
      {hasMetrics && (
        <section>
          <h4 className="text-[14px] font-semibold text-ink">Interview KPIs</h4>
          <p className="text-[13px] leading-5 text-stone-500">Scored by AI from the full transcript, the role and the CV. A person decides.</p>
          <MetricBars metrics={report.metrics} className="mt-4 space-y-5" />
        </section>
      )}
      <List title="Strengths" items={report.strengths} />
      <List title="Weaknesses" items={report.weaknesses} />
      <List title="Recommendations" items={report.recommendations} />
      <List title="What to practise" items={report.suggestions} />
    </div>
  );
}
