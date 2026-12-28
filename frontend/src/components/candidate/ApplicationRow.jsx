import { Badge, Row, StageStrip } from "@/components/app/primitives";
import { applicationTone, stageLabel, stagesFor } from "@/lib/applicationStages";
import { formatDate } from "@/lib/candidateStats";
import CompanyMark from "@/components/shared/CompanyMark";

/** One application in a list: the job, how far it is, and what the company says. */
export default function ApplicationRow({ application, detailed = false }) {
  const applied = `Applied ${formatDate(application.appliedAt)}`;
  return (
    <Row
      to={`/candidate/applications/${application.id}`}
      picture={<CompanyMark name={application.companyName} logo={application.companyLogo} size={36} />}
      title={application.jobTitle}
      meta={detailed ? <>{application.companyName}<span className="block">{applied}, {application.reference}</span></> : application.companyName}
    >
      <span className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <span className="block w-44">
          <span className="block text-[13px] leading-5 text-stone-600">{stageLabel(application.currentStage)}</span>
          <StageStrip small stages={stagesFor(application.currentStage)} className="mt-1" />
        </span>
        {detailed && <span className="sm:w-36"><Badge tone={applicationTone(application)}>{application.statusLabel}</Badge></span>}
        {application.pendingInvitation && <span className="sr-only">Interview invitation waiting</span>}
      </span>
    </Row>
  );
}
