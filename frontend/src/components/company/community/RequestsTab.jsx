import { useState } from "react";
import { ActionDialog, Badge, EmptyState, Select } from "@/components/app/primitives";
import { EligibilityNote, InlineError, Loading } from "@/components/community/communityParts";
import { communitiesApi } from "@/api/communitiesApi";
import { useRemote } from "@/hooks/useRemote";
import { reasonError, requestStatusLabel, requestStatusTone } from "@/lib/communityMap";
import { relativeTime } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";
import { PeopleList, PersonRow } from "./parts";

const FILTERS = ["pending", "approved", "rejected", "auto_rejected"].map((value) => ({ value, label: requestStatusLabel(value), tone: requestStatusTone(value) }));

export default function RequestsTab({ community, onChanged }) {
  const [status, setStatus] = useState("pending");
  const [version, setVersion] = useState(0);
  const [rejecting, setRejecting] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const requests = useRemote((o) => communitiesApi.joinRequests(community.id, { status, pageSize: 50 }, o), [community.id, status, version]);
  const rows = requests.data?.results || [];

  const decide = async (row, call, said) => {
    setBusy(row.id);
    setError("");
    try {
      await call();
      toast(said);
      setVersion((v) => v + 1);
      return true;
    } catch (problem) {
      setError(problem.message);
      return false;
    } finally {
      setRejecting(null);
      setBusy("");
    }
  };
  const approve = async (row) => {
    const done = await decide(row, () => communitiesApi.approveRequest(community.id, row.id), { title: "Request approved", message: `${row.candidate?.name} is a member now and has been told.` });
    if (done) onChanged();
  };
  const reject = (reason) => {
    const problem = reasonError(reason);
    if (problem) return setError(problem);
    return decide(rejecting, () => communitiesApi.rejectRequest(community.id, rejecting.id, reason), { title: "Request rejected", message: "The candidate was told." });
  };

  return (
    <div className="space-y-4">
      <Select label="Request status" value={status} onChange={setStatus} options={FILTERS} className="sm:w-56" />
      {error && <InlineError message={error} />}
      {requests.status === "error" && <InlineError message={requests.error.message} onRetry={requests.reload} />}
      {!requests.data ? requests.status === "loading" && <Loading label="Loading requests" /> : rows.length === 0 ? (
        <EmptyState title={status === "pending" ? "No requests waiting" : "Nothing here"} message={status === "pending" ? "Eligible candidates who ask to join appear here." : "No request has this status."} />
      ) : (
        <PeopleList>
          {rows.map((row) => (
            <PersonRow key={row.id} person={row.candidate} meta={`Asked ${relativeTime(row.createdAt)}`} action={<Badge tone={requestStatusTone(row.status)}>{requestStatusLabel(row.status)}</Badge>}>
              {row.message && <p className="border-l-2 border-stone-300 pl-3 text-[14px] leading-6 text-stone-600 [overflow-wrap:anywhere]">{row.message}</p>}
              <EligibilityNote theirs eligible={row.eligible} reasons={row.reasons} />
              {row.decisionReason && <p className="text-[13px] leading-5 text-stone-500">Reason given: {row.decisionReason}</p>}
              {row.status === "pending" && (
                <div className="flex gap-2">
                  <button type="button" disabled={busy === row.id} onClick={() => approve(row)} className="btn-dark">Approve</button>
                  <button type="button" disabled={busy === row.id} onClick={() => { setError(""); setRejecting(row); }} className="btn-secondary">Reject</button>
                </div>
              )}
            </PersonRow>
          ))}
        </PeopleList>
      )}
      {rejecting && (
        <ActionDialog
          title="Reject this request?"
          message="The candidate is told. A reason is required."
          confirmLabel="Reject"
          tone="danger"
          requireReason
          busy={Boolean(busy)}
          onConfirm={reject}
          onClose={() => !busy && setRejecting(null)}
        />
      )}
    </div>
  );
}
