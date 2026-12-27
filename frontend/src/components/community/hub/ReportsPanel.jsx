// What members reported in this community (team only). The reporter is never named; the team acts by removing
// the content, which also settles the report. Platform admins see the same reports in their own queue.
import { useEffect, useState } from "react";
import { EmptyState, FilterPills, RowList } from "@/components/app/primitives";
import { InlineError, Loading } from "@/components/community/communityParts";
import { communityHubApi } from "@/api/communityHubApi";
import { ago, hubErrorText } from "@/lib/communityHub";
import ContentDialog from "./ContentDialog";
import { useHub } from "./HubContext";

const KIND = { post: "Post", comment: "Comment", message: "Message" };
const STATUSES = [
  { value: "", label: "Open" },
  { value: "actioned", label: "Settled" },
  { value: "dismissed", label: "Dismissed" },
];

export default function ReportsPanel() {
  const { communityId } = useHub();
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(null);

  const [version, setVersion] = useState(0);
  const load = () => setVersion((v) => v + 1);

  useEffect(() => {
    let live = true;
    communityHubApi
      .reports(communityId, { status })
      .then((data) => {
        if (!live) return;
        setRows(data.results);
        setError("");
      })
      .catch((e) => live && setError(hubErrorText(e)));
    return () => {
      live = false;
    };
  }, [communityId, status, version]);

  return (
    <div className="space-y-4">
      <FilterPills label="Show reports" value={status} onChange={(value) => { setStatus(value); setRows(null); }} options={STATUSES} />
      {error && <InlineError message={error} onRetry={load} />}
      {rows === null && !error ? (
        <Loading label="Loading reports" />
      ) : rows?.length === 0 ? (
        <EmptyState title={status ? "Nothing here" : "No open reports"} message={status ? "No reports with that outcome." : "When a member reports a post, comment or message, it appears here."} />
      ) : (
        <RowList aria-label="Reports">
          {rows?.map((r) => (
            <li key={r.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:gap-6 sm:px-5">
              <div className="min-w-0 flex-1 text-[14px] leading-6 [overflow-wrap:anywhere]">
                <p className="text-[13px] leading-5 text-stone-500">{KIND[r.targetType] || r.targetType}{r.preview.exists && <> by <span className="font-medium text-ink">{r.preview.author}</span></>}, reported {ago(r.createdAt)}{r.status === "reviewing" && ", an admin is looking at it"}</p>
                <p className="mt-1 text-ink">{r.preview.exists ? `“${r.preview.text}”` : "This content no longer exists."}</p>
                <p className="mt-1 text-stone-600">Reported because: {r.reason}</p>
              </div>
              {r.preview.removed ? (
                <span className="shrink-0 text-[13px] text-stone-500">Already removed</span>
              ) : r.preview.exists && r.status !== "actioned" && r.status !== "dismissed" && (
                <button type="button" onClick={() => setRemoving(r)} className="btn-secondary shrink-0 self-start">Remove this {KIND[r.targetType]?.toLowerCase()}</button>
              )}
            </li>
          ))}
        </RowList>
      )}
      {removing && <ContentDialog ask="remove" type={removing.targetType} id={removing.targetId} author={removing.preview.author} onGone={load} onClose={() => setRemoving(null)} />}
    </div>
  );
}
