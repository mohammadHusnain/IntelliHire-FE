import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Download, Loader2 } from "lucide-react";
import { Badge, Drawer, Notice, ScoreRow } from "@/components/app/primitives";
import { evaluationApi } from "@/api/evaluationApi";
import { useRemote } from "@/hooks/useRemote";
import { scoreText } from "@/lib/cvMap";
import { saveBlob } from "@/lib/download";
import { canDecide, reportTone, stageLabel } from "@/lib/evaluationMap";
import { words } from "@/lib/interviewSessions";
import { Loading } from "../cvAnalysisParts";
import DecisionForm from "./DecisionForm";

const block = "border-t border-[var(--line)] pt-6";
const heading = "text-[14px] font-semibold text-ink";
const when = (value) => (value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "");

function Report({ report }) {
  const stages = Object.entries(report.stage_summaries || {}).filter(([, text]) => text);
  return (
    <div className="mt-3 space-y-4 text-[14px] leading-6 text-stone-600">
      {report.recommendation && <p className="font-medium text-ink">AI recommendation: {words(report.recommendation)}</p>}
      <p className="text-stone-700">{report.summary}</p>
      {["strengths", "weaknesses"].map((key) => report[key]?.length > 0 && (
        <div key={key}>
          <p className="text-[13px] font-medium text-ink">{words(key)}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">{report[key].map((item, index) => <li key={index}>{item}</li>)}</ul>
        </div>
      ))}
      {stages.length > 0 && (
        <dl className="space-y-2">
          {stages.map(([key, text]) => <div key={key}><dt className="text-[13px] font-medium text-ink">{stageLabel(key)}</dt><dd>{text}</dd></div>)}
        </dl>
      )}
    </div>
  );
}

/** One candidate's scores, the written report, every decision made so far, and the form for the next one. */
export default function EvaluationDrawer({ row, userRole, onClose, onChanged }) {
  const remote = useRemote((options) => evaluationApi.detail(row.application_id, options), [row.application_id]);
  const reloadRef = useRef(remote.reload);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const detail = remote.data;
  const reportStatus = detail?.report_status || row.report_status;
  const decides = canDecide(userRole);

  useEffect(() => {
    reloadRef.current = remote.reload;
  });
  // While the report is being written, ask again every few seconds.
  useEffect(() => {
    if (reportStatus !== "generating") return undefined;
    const timer = setInterval(() => reloadRef.current(), 3500);
    return () => clearInterval(timer);
  }, [reportStatus]);

  const refresh = () => {
    remote.reload();
    onChanged();
  };
  const run = async (action) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  };
  const generate = () => run(async () => {
    await evaluationApi.generateReport(row.application_id);
    refresh();
  });
  const download = () => run(async () => {
    const file = await evaluationApi.downloadPdf(row.application_id);
    saveBlob(file.blob, file.filename || `evaluation-${row.reference}.pdf`);
  });

  const s = detail?.scores;
  const scored = s && [s.cv, s.screening, s.technical].some((value) => value != null);
  return (
    <Drawer title={row.full_name} subtitle={`${words(row.status)}, applied ${when(row.submitted_at)}`} onClose={onClose} footer={<Link to={`/company/candidates/${row.application_id}`} className="btn-secondary w-full">Open candidate</Link>}>
      {!detail ? (remote.error ? <Notice tone="danger" onRetry={remote.reload}>{remote.error.message}</Notice> : <Loading label="Loading candidate evaluation" />) : (
        <div className="space-y-6">
          {(error || remote.error) && <Notice tone="danger">{error || remote.error.message}</Notice>}
          <section>
            <p className="flex items-baseline gap-2"><span className="text-[40px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-ink">{scoreText(s.composite)}</span><span className="text-[14px] text-stone-500">of 100 in total</span></p>
            <ul className="mt-5 space-y-5">
              {[["CV", s.cv], ["Screening", s.screening], ["Technical", s.technical]].map(([label, value]) => <ScoreRow key={label} label={label} value={value} text={value == null ? "Missing" : scoreText(value)} />)}
            </ul>
            {detail.is_partial && <p role="status" className="mt-4 text-[13px] leading-5 text-amber-800">Partial evaluation. Missing: {detail.missing_stages.map(stageLabel).join(", ") || "stage data"}. The total follows the saved rule for missing stages.</p>}
          </section>

          <section className={block}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className={heading}>Report</h3>
              <span className="flex items-center gap-3">
                <Badge tone={reportTone(detail.report_status)}>{words(detail.report_status || "none")}</Badge>
                {detail.report_status === "ready" && <button type="button" onClick={download} disabled={busy} className="btn-secondary"><Download size={16} /> Download PDF</button>}
                {!["generating", "ready"].includes(detail.report_status) && decides && <button type="button" onClick={generate} disabled={busy || !scored} className="btn-secondary">{busy && <Loader2 size={16} className="animate-spin" />} {detail.report_status === "failed" ? "Retry report" : "Generate report"}</button>}
              </span>
            </div>
            {detail.report_status === "ready" ? <Report report={detail.report} /> : (
              <p role={detail.report_status === "generating" ? "status" : undefined} className="mt-2 text-[14px] leading-6 text-stone-600">
                {detail.report_status === "generating" ? "Report generation is running. This view will refresh automatically." : detail.report_status === "failed" ? "Report generation failed. You can retry." : "No generated report is available yet."}
              </p>
            )}
            {(detail.report?.ai_disclaimer || detail.ai_disclaimer) && <p className="mt-3 text-[13px] leading-5 text-stone-500">{detail.report?.ai_disclaimer || detail.ai_disclaimer}</p>}
          </section>

          <section className={block}>
            <h3 className={heading}>Decision history</h3>
            {detail.decisions.length === 0 ? <p className="mt-2 text-[14px] text-stone-600">No HR decision recorded.</p> : (
              <ol className="mt-1 divide-y divide-[var(--line)]">
                {detail.decisions.map((item) => (
                  <li key={item.id} className="py-3 text-[14px] leading-6">
                    <p className="font-medium leading-5 text-ink">{words(item.decision)}</p>
                    <p className="text-[13px] leading-5 text-stone-500">{when(item.decided_at)}, by {item.decided_by.full_name}</p>
                    <p className="mt-1 whitespace-pre-wrap text-stone-600">{item.note || "No rationale provided."}</p>
                    {item.overrode_ai && <p className="text-[13px] leading-5 text-amber-800">Decision differs from AI recommendation ({words(item.ai_recommendation)}).</p>}
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className={block}>
            {decides ? <DecisionForm applicationId={row.application_id} onDecided={refresh} /> : <p className="text-[13px] text-stone-500">Your role has read-only access to HR decisions.</p>}
          </section>
        </div>
      )}
    </Drawer>
  );
}
