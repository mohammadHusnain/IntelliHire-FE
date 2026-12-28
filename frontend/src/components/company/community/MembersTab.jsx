import { useState } from "react";
import { ActionDialog, EmptyState, SearchField, Select } from "@/components/app/primitives";
import { InlineError, Loading } from "@/components/community/communityParts";
import { communitiesApi } from "@/api/communitiesApi";
import { useDebounced } from "@/hooks/useDebounced";
import { useRemote } from "@/hooks/useRemote";
import { reasonError, sourceLabel } from "@/lib/communityMap";
import { relativeTime } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";
import { PeopleList, PersonRow } from "./parts";

const ORDERINGS = [
  { value: "-joined_at", label: "Newest members" },
  { value: "joined_at", label: "Oldest members" },
  { value: "institution", label: "Institution" },
  { value: "skill_match", label: "Best skill match" },
];

export default function MembersTab({ community, manage, onChanged }) {
  const [query, setQuery] = useState("");
  const [ordering, setOrdering] = useState("-joined_at");
  const [version, setVersion] = useState(0);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const search = useDebounced(query);
  const members = useRemote((o) => communitiesApi.members(community.id, { q: search, ordering, pageSize: 50 }, o), [community.id, search, ordering, version]);
  const rows = members.data?.results || [];
  const wanted = community.filters.skills.length;

  const remove = async (reason) => {
    const problem = reasonError(reason);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      await communitiesApi.removeMember(community.id, removing.id, reason);
      toast({ title: "Member removed", message: `${removing.name} was told and can no longer see the posts.` });
      setVersion((v) => v + 1);
      onChanged();
    } catch (refusal) {
      setError(refusal.message);
    } finally {
      setRemoving(null);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <SearchField value={query} onChange={setQuery} placeholder="Search members by name" className="min-w-0 flex-1" />
        <Select sort label="Order members by" value={ordering} onChange={setOrdering} options={ORDERINGS} className="sm:w-48" />
      </div>
      {error && <InlineError message={error} />}
      {members.status === "error" && <InlineError message={members.error.message} onRetry={members.reload} />}
      {!members.data ? members.status === "loading" && <Loading label="Loading members" /> : rows.length === 0 ? (
        search
          ? <EmptyState title="Nobody matches that search" />
          : <EmptyState title="No members yet" message={community.joinMode === "invite_only" ? "Invite candidates from the Invitations tab." : "Eligible candidates can ask to join, and their requests appear under Requests."} />
      ) : (
        <PeopleList>
          {rows.map((member) => (
            <PersonRow
              key={member.id}
              person={member}
              meta={`${sourceLabel(member.source)}, joined ${relativeTime(member.joinedAt)}${wanted ? `, ${member.skillMatch} of ${wanted} skills` : ""}`}
              action={manage && <button type="button" onClick={() => { setError(""); setRemoving(member); }} aria-label={`Remove ${member.name}`} className="btn-ghost">Remove</button>}
            />
          ))}
        </PeopleList>
      )}
      {removing && (
        <ActionDialog
          title={`Remove ${removing.name}?`}
          message="They are told, and they stop seeing this community's posts. Give a reason."
          confirmLabel="Remove"
          tone="danger"
          requireReason
          busy={busy}
          onConfirm={remove}
          onClose={() => !busy && setRemoving(null)}
        />
      )}
    </div>
  );
}
