// One screening or technical interview as the hiring team reviews it: the KPI insights, the report and the full
// transcript. `value` is GET /api/interviews/<id>/.
import { Badge } from "@/components/app/primitives";
import InterviewInsights from "@/components/app/InterviewInsights";

const title = (value) => String(value || "").replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());

export default function InterviewDetail({ value }) {
  const report = value.report || {};
  const hasReport = Boolean(report.summary || Object.keys(report.metrics || {}).length);
  return (
    <div className="mt-4 space-y-4 border-t border-[var(--line)] pt-4">
      {value.ai_disclaimer && <p className="text-[12px] leading-relaxed text-stone-500">{value.ai_disclaimer}</p>}
      {(value.overall_score != null || value.recommendation || report.technical_relevance) && (
        <div className="flex flex-wrap gap-2 text-[13px]">
          {value.overall_score != null && <Badge tone="neutral">Overall {value.overall_score}/100</Badge>}
          {value.recommendation && <Badge tone={value.recommendation === "advance" ? "success" : value.recommendation === "hold" ? "warning" : "danger"}>{title(value.recommendation)}</Badge>}
          {report.technical_relevance && <Badge tone="neutral">Technical relevance: {report.technical_relevance}</Badge>}
        </div>
      )}
      {hasReport ? <InterviewInsights report={report} audience="hr" /> : value.report_message ? (
        <p className="rounded-lg bg-stone-50 px-3 py-2.5 text-[13px] text-stone-600">{value.report_message}</p>
      ) : null}
      <div>
        <h4 className="text-[12px] font-semibold uppercase text-stone-400">Interview transcript</h4>
        {!value.turns?.length ? <p className="mt-2 text-[13px] text-stone-500">No answers have been recorded yet.</p> : (
          <ol className="mt-2 space-y-3">
            {value.turns.map((turn) => (
              <li key={turn.index} className="rounded-xl border border-[var(--line)] p-3.5">
                <p className="text-[13px] font-semibold text-ink">{turn.index}. {turn.question_text}{turn.is_follow_up && <Badge tone="warning" className="ml-2">Follow-up</Badge>}</p>
                <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-stone-600">{turn.answer_text || "No answer recorded."}</p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-stone-500">
                  {turn.score != null && <span>Score {turn.score}/10</span>}
                  {turn.feedback && <span>{turn.feedback}</span>}
                  {turn.topic && <span>Topic: {turn.topic}</span>}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
