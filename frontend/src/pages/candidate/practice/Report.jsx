import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { Card, CardHeader, Fold, Notice, PageHeader, PageState, ScoreTile } from "@/components/app/primitives";
import { MetricBars } from "@/components/app/InterviewInsights";
import { PointList, ReportCard, ReportPair, ReportTop } from "@/components/candidate/ReportParts";
import { mockInterviewApi as api } from "@/api/mockInterviewApi";
import { useRemote } from "@/hooks/useRemote";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";
import { SCORING, levelLabel, styleLabel } from "./options";

const answers = (n) => `${n} answer${n === 1 ? "" : "s"}`;

export default function Report() {
  const { id } = useParams();
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const remote = useRemote((o) => api.get(id, o), [id, version]);
  const s = remote.data;
  const scoring = s && SCORING.includes(s.status);

  // While the call is being scored, look again every few seconds.
  useEffect(() => {
    if (!scoring) return undefined;
    const timer = setTimeout(() => setVersion((v) => v + 1), 4000);
    return () => clearTimeout(timer);
  }, [scoring, version]);

  const retry = async () => {
    setBusy(true);
    try {
      await api.retryFeedback(id);
      toast({ title: "Feedback queued" });
      setVersion((v) => v + 1);
    } catch (e) {
      toast({ type: "error", title: "Could not retry", message: e.message });
    } finally {
      setBusy(false);
    }
  };

  const all = <Link to="/candidate/reports" className="btn-secondary">All sessions</Link>;
  if (remote.status === "error" && !s) return <PageState kind="error" message={remote.error.status === 404 ? "This session was not found." : remote.error.message} onRetry={remote.reload} action={all} />;
  if (!s) return <PageState title="Loading the report" />;

  const r = s.report || {};
  const facts = [answers(s.answered_count), styleLabel(s.details?.style).toLowerCase(), levelLabel(s.details?.experience_level).toLowerCase()].filter(Boolean).join(", ");
  const focus = s.details?.focus?.length ? `, on ${s.details.focus.join(", ")}` : "";
  const hasAreas = Object.keys(r.metrics || {}).length > 0;
  const hasNext = [r.recommendations, r.weaknesses, r.suggestions].some((x) => x?.length);

  return (
    <div className="space-y-6">
      <PageHeader title={`${s.role_title || "General"} practice`} subtitle={`${formatDate(s.date)}${focus}`}
        actions={<>{all}<Link to="/candidate/interview/setup" className="btn-primary">Practise again</Link></>} />

      <ReportTop tile={<ScoreTile label="Overall score" value={s.overall_score} empty={scoring ? "Scoring now" : "Not scored"} note={facts} />}>
        {(scoring || s.feedback_status !== "ready") && (
          <Notice
            busy={scoring}
            tone={!scoring && s.feedback_status === "failed" ? "warning" : "neutral"}
            action={["failed", "partial"].includes(s.feedback_status) && (
              <button type="button" onClick={retry} disabled={busy} className="btn-secondary"><RefreshCw size={16} /> Try feedback again</button>
            )}
          >
            {scoring ? "Your interview is being scored. This page updates by itself." : s.feedback_message}
          </Notice>
        )}
        {hasAreas && (
          <Card className="p-5 sm:p-6">
            <CardHeader title="Each area" subtitle="0 to 10, with the evidence from your answers." />
            <div className="mt-5"><MetricBars metrics={r.metrics} /></div>
          </Card>
        )}
      </ReportTop>

      {(hasNext || r.strengths?.length || r.summary) && (
        <ReportPair>
          {hasNext && (
            <ReportCard title="What to do next">
              <PointList items={r.recommendations} />
              <PointList title="To improve" items={r.weaknesses} />
              <PointList title="What to practise" items={r.suggestions} />
            </ReportCard>
          )}
          {(r.summary || r.strengths?.length > 0) && (
            <ReportCard title="What went well">
              {r.summary && <p className="text-[14px] leading-6 text-stone-700">{r.summary}</p>}
              <PointList title="Strengths" items={r.strengths} />
            </ReportCard>
          )}
        </ReportPair>
      )}

      <Fold title="Transcript" hint={s.transcript.length ? `${answers(s.transcript.length)}, as transcribed` : "No answers were recorded."} open={!s.report}>
        {s.transcript.length === 0 ? <p className="text-[14px] text-stone-500">No answers were recorded.</p> : (
          <ol className="space-y-6">
            {s.transcript.map((t) => (
              <li key={t.index} className="max-w-[72ch] text-[14px] leading-6">
                <p className="font-medium text-ink"><span className="sr-only">Interviewer: </span>{t.question}</p>
                <div className="mt-2 border-l-2 border-[var(--line)] pl-4">
                  <p className="text-[13px] text-stone-500">You</p>
                  <p className="whitespace-pre-line text-stone-700">{t.answer}</p>
                  {t.score != null && <p className="mt-1 text-[13px] text-stone-500">Answer score {t.score}/10{t.feedback ? `. ${t.feedback}` : ""}</p>}
                </div>
              </li>
            ))}
          </ol>
        )}
      </Fold>
    </div>
  );
}
