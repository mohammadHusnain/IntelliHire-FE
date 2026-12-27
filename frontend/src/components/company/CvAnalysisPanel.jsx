// What Module 6 read out of one candidate's CV, on their profile (guide §6.5). `analysis` is loaded by the page.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Card, CardHeader, Notice } from "@/components/app/primitives";
import { cvAnalysisApi } from "@/api/cvAnalysisApi";
import { canRunScreening } from "@/lib/cvMap";
import { ROUTES } from "@/config/routes";
import { toast } from "@/store/toastStore";
import { AnalysisStateBadge, CvAnalysis, Loading } from "./cvAnalysisParts";

const notAnalysed = (error) => error?.code === "not_analysed" || error?.status === 404;

export default function CvAnalysisPanel({ applicationId, jobId, memberRole, analysis }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const body = analysis.data;

  const rerun = async () => {
    setBusy(true);
    setError("");
    try {
      await cvAnalysisApi.rerun(applicationId);
      toast({ title: "Analysis queued", message: "This CV will be read again in the background." });
      analysis.reload();
    } catch (problem) {
      setError(problem.message);
      if (problem.code === "analysis_in_progress") analysis.reload();
    } finally {
      setBusy(false);
    }
  };

  const retry = canRunScreening({ memberRole }) && (
    <button type="button" onClick={rerun} disabled={busy} className="btn-secondary">{busy && <Loader2 size={16} className="animate-spin" />} Analyse again</button>
  );
  const problem = analysis.status === "error" ? analysis.error : null;

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardHeader title="CV analysis" />
        <div className="flex flex-wrap items-center gap-3">
          {body?.status && body.status !== "completed" && <AnalysisStateBadge status={body.status} />}
          {jobId && <Link to={ROUTES.COMPANY.JOB_CV_ANALYSIS.replace(":id", jobId)} className="quiet-link">Full ranking</Link>}
          {body && !body.failure_reason && retry}
        </div>
      </div>

      <div className="mt-4 space-y-4">
        {!body && !problem && <Loading label="Loading the CV analysis" />}
        {!body && notAnalysed(problem) && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] text-stone-600">This CV has not been analysed yet.</p>
            {retry}
          </div>
        )}
        {problem && !notAnalysed(problem) && <Notice tone="danger" onRetry={analysis.reload}>{problem.message}</Notice>}
        {error && <p role="alert" className="text-[13px] text-red-700">{error}</p>}
        {body && <CvAnalysis body={body} retry={retry} fold />}
      </div>
    </Card>
  );
}
