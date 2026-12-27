import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { trackingApi } from "@/api/trackingApi";
import { EmptyState, Notice, PageHeader, PageState, Pager, RowList, Select } from "@/components/app/primitives";
import ApplicationDetail from "@/components/candidate/ApplicationDetail";
import ApplicationRow from "@/components/candidate/ApplicationRow";
import { useRemote } from "@/hooks/useRemote";
import { USE_MOCK_API } from "@/config/env";

const STATUS_FILTERS = [
  { value: "", label: "All applications" }, { value: "submitted", label: "Submitted" }, { value: "under_review", label: "Reviewing" },
  { value: "shortlisted", label: "Shortlisted" }, { value: "interview", label: "Interview scheduled" }, { value: "selected", label: "Selected" },
  { value: "rejected", label: "Not selected" }, { value: "on_hold", label: "On hold" },
];

export default function CandidateApplications() {
  const { id } = useParams();
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  if (USE_MOCK_API) return <EmptyState title="Application tracking unavailable" message="Application tracking is available when connected to the IntelliHire backend." />;
  return id
    ? <ApplicationDetail id={id} />
    : <ApplicationList status={status} setStatus={setStatus} page={page} setPage={setPage} />;
}

function ApplicationList({ status, setStatus, page, setPage }) {
  const result = useRemote(({ signal }) => trackingApi.list({ status, page, pageSize: 10 }, { signal }), [status, page]);
  const data = result.data;
  const filter = (value) => {
    setStatus(value);
    setPage(1);
  };
  const recover = <Link to="/track/request-link" className="btn-secondary">Recover tracking links</Link>;

  return (
    <div>
      <PageHeader title="Applications" subtitle="Every job you applied for, and the step it is at." actions={recover} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Select label="Filter applications by status" value={status} onChange={filter} options={STATUS_FILTERS} className="w-full sm:w-56" />
        {data && <p className="text-[14px] tabular-nums text-stone-500">{data.count} application{data.count === 1 ? "" : "s"}</p>}
      </div>

      {result.status === "loading" && !data && <PageState title="Loading applications" />}
      {result.status === "error" && !data && <PageState kind="error" message={result.error.message} onRetry={result.reload} />}
      {result.status === "error" && data && <Notice tone="danger" className="mb-4">Refresh failed: {result.error.message}</Notice>}

      {data?.results.length === 0 && (
        <EmptyState
          title="No applications found"
          message={status ? "Try another status filter, or clear the filter to see all applications." : "Applications submitted with your verified email or linked to your account will appear here."}
          action={status ? <button type="button" onClick={() => filter("")} className="btn-secondary">Clear filter</button> : recover}
        />
      )}
      {data?.results.length > 0 && (
        <>
          <RowList aria-label="Applications" aria-busy={result.refreshing}>
            {data.results.map((application) => <ApplicationRow key={application.id} application={application} detailed />)}
          </RowList>
          <Pager page={page} onPage={setPage} hasPrevious={!!data.hasPrevious} hasNext={!!data.hasNext} busy={result.refreshing} />
        </>
      )}
    </div>
  );
}
