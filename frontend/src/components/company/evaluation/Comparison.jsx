import { X } from "lucide-react";
import { Card, CardHeader } from "@/components/app/primitives";
import { scoreText } from "@/lib/cvMap";
import { stageLabel } from "@/lib/evaluationMap";
import { words } from "@/lib/interviewSessions";

const SCORES = [["Total", "composite"], ["CV", "cv"], ["Screening", "screening"], ["Technical", "technical"]];

/** Up to four candidates side by side. In each row the best score stands out. */
export default function Comparison({ applications, onClose }) {
  const best = (key) => Math.max(...applications.map((item) => Number(item.scores?.[key] ?? -1)));
  const name = "py-2.5 pr-4 text-[13px] font-medium text-stone-500";
  return (
    <Card className="p-5">
      <CardHeader title="Side by side" action={<button type="button" aria-label="Close comparison" onClick={onClose} className="btn-icon -mr-2 -mt-2"><X size={18} /></button>} />
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[480px] text-left text-[14px]">
          <thead>
            <tr>
              <th className={name}><span className="sr-only">Measure</span></th>
              {applications.map((item) => <th key={item.application_id} className="px-3 py-2.5 font-medium text-ink">{item.full_name}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {SCORES.map(([label, key]) => (
              <tr key={key}>
                <th className={name}>{label}</th>
                {applications.map((item) => {
                  const value = item.scores?.[key];
                  return <td key={item.application_id} className={`px-3 py-2.5 tabular-nums ${value == null ? "text-stone-500" : Number(value) === best(key) ? "font-semibold text-ink" : "text-stone-600"}`}>{value == null ? "Missing" : scoreText(value)}</td>;
                })}
              </tr>
            ))}
            <tr><th className={name}>Missing stages</th>{applications.map((item) => <td key={item.application_id} className="px-3 py-2.5 text-stone-600">{item.missing_stages.map(stageLabel).join(", ") || "None"}</td>)}</tr>
            <tr><th className={name}>Recommendation</th>{applications.map((item) => <td key={item.application_id} className="px-3 py-2.5 text-stone-600">{item.recommendation ? words(item.recommendation) : "Not available"}</td>)}</tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}
