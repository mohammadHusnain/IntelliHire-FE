import { Loader2 } from "lucide-react";
import { Drawer, EmptyState, Notice } from "@/components/app/primitives";
import { cvAnalysisApi } from "@/api/cvAnalysisApi";
import { useRemote } from "@/hooks/useRemote";
import { CvAnalysis, Loading } from "../cvAnalysisParts";

/** The evidence behind one row of the ranking. `onRetry` reads the CV again, for whoever may ask for that. */
export default function AnalysisDrawer({ row, onClose, onRetry, retrying }) {
  const analysis = useRemote((options) => cvAnalysisApi.analysis(row.id, options), [row.id]);
  const body = analysis.data;
  const problem = analysis.status === "error" ? analysis.error : null;
  const missing = problem?.code === "not_analysed" || problem?.status === 404;
  const retry = onRetry && ["failed", "manual_review"].includes(body?.status) && (
    <button type="button" onClick={onRetry} disabled={retrying} className="btn-secondary">{retrying && <Loader2 size={16} className="animate-spin" />} Analyse again</button>
  );
  return (
    <Drawer title={row.full_name} subtitle={`${row.reference}, ${row.email}`} onClose={onClose}>
      {!body && !problem && <Loading label="Loading CV analysis" />}
      {missing && <EmptyState title="No analysis available" message="This CV has not been analysed, or the analysis record is not available." className="!border-0" />}
      {problem && !missing && <Notice tone="danger" onRetry={analysis.reload}>{problem.message}</Notice>}
      {body && <CvAnalysis body={body} retry={retry} />}
    </Drawer>
  );
}
