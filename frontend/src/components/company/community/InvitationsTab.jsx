import { useState } from "react";
import { Badge, EmptyState } from "@/components/app/primitives";
import { InlineError, Loading } from "@/components/community/communityParts";
import { communitiesApi } from "@/api/communitiesApi";
import { useRemote } from "@/hooks/useRemote";
import { invitationStatusLabel, invitationStatusTone } from "@/lib/communityMap";
import { formatDate, relativeTime } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";
import CandidateFinder from "./CandidateFinder";
import { PeopleList } from "./parts";

export default function InvitationsTab({ community }) {
  const [version, setVersion] = useState(0);
  const [finding, setFinding] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const invitations = useRemote((o) => communitiesApi.invitations(community.id, { pageSize: 50 }, o), [community.id, version]);
  const rows = invitations.data?.results || [];
  const find = <button type="button" onClick={() => setFinding(true)} className="btn-secondary">Find candidates</button>;

  const revoke = async (row) => {
    setBusy(row.id);
    setError("");
    try {
      await communitiesApi.revokeInvitation(community.id, row.id);
      toast({ title: "Invitation withdrawn" });
      setVersion((v) => v + 1);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-4">
      {error && <InlineError message={error} />}
      {invitations.status === "error" && <InlineError message={invitations.error.message} onRetry={invitations.reload} />}
      {!invitations.data ? invitations.status === "loading" && <Loading label="Loading invitations" /> : rows.length === 0 ? (
        <EmptyState title="No invitations yet" message="Search candidates who allow companies to find them, and invite the ones you want." action={find} />
      ) : (
        <>
          <div className="flex justify-end">{find}</div>
          <PeopleList>
            {rows.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="truncate text-[14px] font-medium leading-5 text-ink">{row.name}</p>
                  <p className="text-[13px] leading-5 text-stone-500">Sent {relativeTime(row.createdAt)}{row.status === "pending" && row.expiresAt && `, expires ${formatDate(row.expiresAt)}`}</p>
                  {row.message && <p className="mt-1 text-[13px] leading-5 text-stone-600 [overflow-wrap:anywhere]">“{row.message}”</p>}
                </div>
                <Badge tone={invitationStatusTone(row.status)}>{invitationStatusLabel(row.status)}</Badge>
                {row.status === "pending" && <button type="button" disabled={busy === row.id} onClick={() => revoke(row)} className="btn-ghost -mr-3">Withdraw</button>}
              </li>
            ))}
          </PeopleList>
        </>
      )}
      {finding && <CandidateFinder community={community} onClose={() => setFinding(false)} onInvited={() => setVersion((v) => v + 1)} />}
    </div>
  );
}
