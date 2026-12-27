// One screening or technical interview as the hiring team reviews it: the KPI insights, the report and the full
// transcript. `value` is GET /api/interviews/<id>/. A screening also shows its fit check: what the call established
// (salary, work arrangement, experience, ...) against what the role requires.
import { CheckCircle2, CircleHelp, Info, XCircle } from "lucide-react";
import { Badge } from "@/components/app/primitives";
import InterviewInsights from "@/components/app/InterviewInsights";
import { recommendationTone, words } from "@/lib/interviewSessions";

const FIT_STATUS = {
  pass: { icon: CheckCircle2, className: "text-emerald-700", label: "Meets" },
  fail: { icon: XCircle, className: "text-red-700", label: "Outside the requirement" },
  unknown: { icon: CircleHelp, className: "text-stone-500", label: "Not established" },
  info: { icon: Info, className: "text-stone-500", label: "Stated" },
};
const heading = "text-[14px] font-semibold text-ink";

function FitChecks({ fit }) {
  if (!fit?.checks?.length) return null;
  return (
    <section>
      <h4 className={heading}>Fit with the role&apos;s requirements</h4>
      <p className="text-[13px] leading-5 text-stone-500">{fit.meets_requirements ? "Nothing the candidate said is outside the role's requirements." : "The candidate is outside at least one requirement, so the screening is not recommended."}</p>
      <ul className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {fit.checks.map((row) => {
          const { icon: Icon, className, label } = FIT_STATUS[row.status] || FIT_STATUS.info;
          return (
            <li key={row.key} className="flex items-start gap-3 py-2.5 text-[14px] leading-6">
              <Icon size={16} className={`mt-1 shrink-0 ${className}`} aria-label={label} />
              <span className="min-w-0">
                <span className="block font-medium text-ink">{row.label}</span>
                <span className="block text-stone-600">{row.detail}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function InterviewDetail({ value }) {
  const report = value.report || {};
  const hasReport = Boolean(report.summary || Object.keys(report.metrics || {}).length);
  return (
    <div className="space-y-6">
      {(value.overall_score != null || value.recommendation || report.technical_relevance) && (
        <div className="flex flex-wrap items-center gap-2">
          {value.overall_score != null && <span className="mr-1 text-[20px] font-semibold leading-7 tabular-nums text-ink">{value.overall_score}/100</span>}
          {report.fit && <Badge tone={report.fit.meets_requirements ? "success" : "danger"}>{report.fit.meets_requirements ? "Fits the requirements" : "Outside the requirements"}</Badge>}
          {value.recommendation && <Badge tone={recommendationTone(value.recommendation)}>{words(value.recommendation)}</Badge>}
          {report.technical_relevance && <Badge tone="neutral">Technical relevance: {report.technical_relevance}</Badge>}
        </div>
      )}
      {value.ai_disclaimer && <p className="text-[13px] leading-5 text-stone-500">{value.ai_disclaimer}</p>}
      {hasReport ? <InterviewInsights report={report} /> : value.report_message ? <p className="text-[14px] leading-6 text-stone-600">{value.report_message}</p> : null}
      <FitChecks fit={report.fit} />
      <section>
        <h4 className={heading}>Interview transcript</h4>
        {!value.turns?.length ? <p className="mt-1 text-[14px] text-stone-500">No answers have been recorded yet.</p> : (
          <ol className="mt-1 divide-y divide-[var(--line)]">
            {value.turns.map((turn) => (
              <li key={turn.index} className="py-4 text-[14px] leading-6">
                <p className="font-medium text-ink">{turn.index}. {turn.question_text}{turn.is_follow_up && <Badge tone="neutral" className="ml-2">Follow-up</Badge>}</p>
                <p className="mt-1 whitespace-pre-wrap text-stone-600">{turn.answer_text || "No answer recorded."}</p>
                {(turn.score != null || turn.feedback || turn.topic) && (
                  <div className="mt-1 flex flex-wrap gap-x-4 text-[13px] leading-5 text-stone-500">
                    {turn.score != null && <span>Score {turn.score}/10</span>}
                    {turn.feedback && <span>{turn.feedback}</span>}
                    {turn.topic && <span>Topic: {turn.topic}</span>}
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
