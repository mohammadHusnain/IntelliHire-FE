import { Link, useNavigate } from "react-router-dom";
import { Badge, DataTable } from "@/components/app/primitives";
import { statusLabel, statusTone } from "@/lib/applicationMap";
import { formatDate } from "@/lib/candidateStats";
import { cvLabel, scoreText } from "@/lib/cvMap";
import { ROUTES } from "@/config/routes";

const to = (a) => `/company/candidates/${a.id}`;
// The whole row opens the person as well; a click on a link inside it must not count twice.
const once = (e) => e.stopPropagation();

function CvMatch({ a }) {
  if (a.cvScore == null && !a.cvLabel) return <span className="text-stone-500">—</span>;
  const score = a.cvScore != null && `${scoreText(a.cvScore)}%`;
  return (
    <span className="flex items-baseline gap-2 whitespace-nowrap">
      {score && (a.job?.id
        ? <Link to={ROUTES.COMPANY.JOB_CV_ANALYSIS.replace(":id", a.job.id)} onClick={once} title="Open the CV analysis for this role" className="quiet-link tabular-nums">{score}</Link>
        : <span className="font-medium tabular-nums text-ink">{score}</span>)}
      {a.cvLabel && <span className="text-[13px] text-stone-500">{cvLabel(a.cvLabel)}</span>}
    </span>
  );
}

const columns = (showRole) => [
  {
    key: "name",
    label: "Candidate",
    className: "max-w-[260px]",
    cell: (a) => (
      <>
        <Link to={to(a)} onClick={once} className="block truncate font-medium leading-5 text-ink">{a.name}</Link>
        <span className="block truncate text-[13px] leading-5 text-stone-500">{a.email}</span>
      </>
    ),
  },
  ...(showRole ? [{ key: "role", label: "Role", className: "max-w-[200px]", cell: (a) => <span className="block truncate text-stone-600">{a.job?.title || "—"}</span> }] : []),
  { key: "education", label: "Education", className: "wide-only max-w-[240px]", cell: (a) => <span className="block truncate text-stone-600">{[a.educationLabel, a.institution].filter(Boolean).join(", ")}</span> },
  { key: "cv", label: "CV match", cell: (a) => <CvMatch a={a} /> },
  { key: "status", label: "Stage", cell: (a) => <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge> },
  { key: "applied", label: "Applied", className: "wide-only whitespace-nowrap", cell: (a) => <span className="text-stone-600">{formatDate(a.submittedAt)}</span> },
];

/** The same person on a phone. */
function ApplicantCard({ a }) {
  return (
    <Link to={to(a)} className="surface surface-hover flex items-start justify-between gap-3 p-4">
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-medium leading-5 text-ink">{a.name}</span>
        <span className="block truncate text-[13px] leading-5 text-stone-500">{a.job?.title || a.email}</span>
        <span className="mt-1 block text-[13px] leading-5 text-stone-500">
          {a.educationLabel}{a.cvScore != null && <>, <span className="font-medium tabular-nums text-ink">{scoreText(a.cvScore)}% match</span></>}{a.cvLabel && <>, {cvLabel(a.cvLabel).toLowerCase()}</>}
        </span>
      </span>
      <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>
    </Link>
  );
}

/** The candidates as a table (cards on a phone). `showRole` when the list holds more than one role; `selection` when the person may change stages. */
export default function ApplicantsTable({ rows, showRole, selection, empty }) {
  const navigate = useNavigate();
  return (
    <DataTable
      columns={columns(showRole)}
      rows={rows}
      rowKey={(a) => a.id}
      onRowClick={(a) => navigate(to(a))}
      {...selection}
      renderCard={(a) => <ApplicantCard a={a} />}
      empty={empty}
    />
  );
}
