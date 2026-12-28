import { useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Loader2 } from "lucide-react";
import { trackingApi } from "@/api/trackingApi";
import { Badge, Card, CardHeader, FactList, PageHeader, PageState, SideLayout, StageStrip } from "@/components/app/primitives";
import { useRemote } from "@/hooks/useRemote";
import { applicationTone } from "@/lib/applicationStages";
import CompanyMark from "@/components/shared/CompanyMark";

const date = (value) => (value ? new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—");
const dateTime = (value) => (value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—");

/** One application, as its candidate may see it: where it stands, what waits for them, what happened. */
export default function ApplicationDetail({ id }) {
  const detail = useRemote(({ signal }) => trackingApi.detail(id, { signal }), [id]);
  const all = <Link to="/candidate/applications" className="btn-secondary">All applications</Link>;

  if (detail.status === "loading") return <PageState title="Loading application" />;
  if (detail.status === "error" && !detail.data) return <PageState kind="error" message={detail.error.status === 404 ? "Application not found." : detail.error.message} onRetry={detail.reload} action={all} />;

  const application = detail.data;
  if (!application) return null;
  const stage = application.currentStage ? application.stages.find((s) => s.key === application.currentStage)?.label || "In progress" : "Decision recorded";

  const side = (
    <>
      <Card className="p-5">
        <FactList items={[["Company", application.companyName], ["Applied", date(application.appliedAt)], ["Reference", application.reference], ["Current stage", stage]]} />
      </Card>
      <div>
        <h2 className="text-[14px] font-semibold leading-6 text-ink">Candidate privacy</h2>
        <p className="text-[13px] leading-5 text-stone-500">This view contains candidate-safe milestones only. Interview feedback, internal notes, and assessment scores are private to the hiring team.</p>
      </div>
    </>
  );

  return (
    <div>
      <PageHeader picture={<CompanyMark name={application.companyName} logo={application.companyLogo} size={56} className="!rounded-2xl" />} title={application.jobTitle} subtitle={application.companyName} actions={all} />
      <SideLayout side={side}>
        <Card className="p-5 sm:p-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[16px] font-semibold leading-6 text-ink">Where it stands</h2>
            <Badge tone={applicationTone(application)}>{application.statusLabel}</Badge>
          </div>
          <StageStrip stages={application.stages} />
        </Card>

        {application.pendingInvitation && <Invitation id={id} invitation={application.pendingInvitation} />}

        {application.decision && (
          <Card className="p-5 sm:p-6">
            <CardHeader title="Hiring team decision" subtitle={`Recorded ${dateTime(application.decision.decidedAt)}`} />
            <p className="mt-3 text-[16px] leading-6 text-ink">{application.decision.label}</p>
          </Card>
        )}

        <Card className="p-5 sm:p-6">
          <CardHeader title="Status updates" subtitle="Newest changes the company shares with you." />
          {application.timeline.length ? (
            <ol className="mt-5">
              {application.timeline.map((event, index) => (
                <li key={`${event.status}-${event.at}-${index}`} className="relative flex gap-4 pb-6 last:pb-0">
                  {index < application.timeline.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-1 top-4 w-px bg-[var(--line)]" />}
                  <span aria-hidden="true" className="mt-1.5 h-[9px] w-[9px] shrink-0 rounded-full bg-stone-400" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium leading-5 text-ink">{event.label}</span>
                    <time className="block text-[13px] leading-5 text-stone-500" dateTime={event.at}>{dateTime(event.at)}</time>
                  </span>
                </li>
              ))}
            </ol>
          ) : <p className="mt-4 text-[14px] text-stone-500">No status updates have been recorded yet.</p>}
        </Card>
      </SideLayout>
    </div>
  );
}

/** The interview waiting for the candidate. The link to it is made when they ask, and is shown once. */
function Invitation({ id, invitation }) {
  const [link, setLink] = useState(null);
  const [error, setError] = useState("");
  const [requesting, setRequesting] = useState(false);

  const getInterviewLink = async () => {
    if (requesting) return;
    setRequesting(true);
    setError("");
    setLink(null);
    try { setLink(await trackingApi.refreshCandidateInterviewLink(id)); }
    catch (e) { setError(e.message); }
    finally { setRequesting(false); }
  };

  return (
    <section aria-label="Interview invitation" className="rounded-2xl border border-brand bg-brand-soft p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold leading-6 text-ink">{invitation.kind === "technical" ? "Technical" : "Screening"} interview invitation</h2>
          <p className="text-[14px] leading-6 text-stone-700">Invitation expires {dateTime(invitation.expiresAt)}.</p>
        </div>
        {link ? <a href={link.url} className="btn-primary w-full sm:w-auto">Open interview <ExternalLink size={16} aria-hidden /></a> : (
          <button type="button" disabled={requesting || !invitation.canGetLink} onClick={getInterviewLink} className="btn-primary w-full sm:w-auto">
            {requesting && <Loader2 size={16} className="animate-spin" />} Get fresh interview link
          </button>
        )}
      </div>
      {error && <p role="alert" className="mt-3 text-[14px] text-red-700">{error}</p>}
    </section>
  );
}
