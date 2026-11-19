// One screening or technical interview as the hiring team reviews it: the KPI insights, the report and the full
// transcript. `value` is GET /api/interviews/<id>/. A screening also shows its fit check: what the call established
// (salary, work arrangement, experience, ...) against what the role requires.
import { CheckCircle2, CircleHelp, Info, XCircle } from "lucide-react";
import { Badge, Card, CardHeader } from "@/components/app/primitives";
import InterviewInsights from "@/components/app/InterviewInsights";

const FIT_STATUS = {
  pass: { icon: CheckCircle2, className: "text-emerald-600", label: "Meets" },
  fail: { icon: XCircle, className: "text-red-600", label: "Outside the requirement" },
  unknown: { icon: CircleHelp, className: "text-stone-400", label: "Not established" },
  info: { icon: Info, className: "text-stone-400", label: "Stated" },
};

export function FitChecks({ fit }) {
  if (!fit?.checks?.length) return null;
  return (
    <Card className="p-5">
      <CardHeader
        title="Fit with the role's requirements"
        subtitle={fit.meets_requirements ? "Nothing the candidate said is outside the role's requirements." : "The candidate is outside at least one requirement, so the screening is not recommended."}
      />
      <ul className="mt-4 divide-y divide-[var(--line)]">
        {fit.checks.map((row) => {
          const { icon: Icon, className, label } = FIT_STATUS[row.status] || FIT_STATUS.info;
          return (
            <li key={row.key} className="flex items-start gap-3 py-2.5 text-[13px]">
              <Icon size={16} className={`mt-0.5 shrink-0 ${className}`} aria-label={label} />
              <span className="w-40 shrink-0 font-semibold text-ink">{row.label}</span>
              <span className="min-w-0 flex-1 text-stone-600">{row.detail}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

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
          {report.fit && <Badge tone={report.fit.meets_requirements ? "success" : "danger"}>{report.fit.meets_requirements ? "Fits the requirements" : "Outside the requirements"}</Badge>}
          {value.recommendation && <Badge tone={value.recommendation === "advance" ? "success" : value.recommendation === "hold" ? "warning" : "danger"}>{title(value.recommendation)}</Badge>}
          {report.technical_relevance && <Badge tone="neutral">Technical relevance: {report.technical_relevance}</Badge>}
        </div>
      )}
      <FitChecks fit={report.fit} />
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
