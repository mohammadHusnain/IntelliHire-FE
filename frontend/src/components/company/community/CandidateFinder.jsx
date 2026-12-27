import { useState } from "react";
import { Drawer, FormField, SearchField } from "@/components/app/primitives";
import { EligibilityNote, InlineError, Loading } from "@/components/community/communityParts";
import { communitiesApi } from "@/api/communitiesApi";
import { useDebounced } from "@/hooks/useDebounced";
import { useRemote } from "@/hooks/useRemote";
import { LIMITS } from "@/lib/communityMap";
import { toast } from "@/store/toastStore";
import { PeopleList, PersonRow } from "./parts";

/**
 * Candidate search for invitations. The server only returns candidates who allow companies to
 * find them and whose email is verified, and it never sends an email address, a phone number or a CV.
 */
export default function CandidateFinder({ community, onClose, onInvited }) {
  const [query, setQuery] = useState("");
  const [eligibleOnly, setEligibleOnly] = useState(false);
  const [inviting, setInviting] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const search = useDebounced(query);
  const results = useRemote((o) => communitiesApi.searchCandidates(community.id, { q: search, eligibleOnly }, o), [community.id, search, eligibleOnly]);
  const rows = results.data || [];

  const invite = async (row) => {
    setInviting(row.id);
    setError("");
    try {
      const created = await communitiesApi.invite(community.id, row.id, message);
      const warn = created.eligibility && created.eligibility.eligible === false;
      toast({
        type: warn ? "warning" : "success",
        title: `${row.full_name || row.name || "Candidate"} invited`,
        message: warn ? "They do not meet the requirements, but you chose them, so the invitation stands." : "They were emailed and will see it in the app.",
      });
      setMessage("");
      onInvited();
    } catch (problem) {
      setError(problem.message);
    } finally {
      setInviting("");
    }
  };

  return (
    <Drawer title="Find candidates" subtitle={`Invite people to ${community.name}`} onClose={onClose}>
      <div className="space-y-5">
        <p className="text-[13px] leading-5 text-stone-500">Only candidates who turned on “let companies find me” and verified their email appear here. Their contact details and CV are never shown.</p>
        <FormField label="Message with the invitation (optional)" htmlFor="invite-message">
          <input id="invite-message" value={message} maxLength={LIMITS.message} onChange={(e) => setMessage(e.target.value)} className="field" placeholder="We thought this group would suit you." />
        </FormField>
        <SearchField value={query} onChange={setQuery} placeholder="Name, headline, institution, degree or skill" />
        <label className="flex min-h-[24px] items-center gap-3 text-[14px] text-ink">
          <input type="checkbox" checked={eligibleOnly} onChange={(e) => setEligibleOnly(e.target.checked)} className="h-4 w-4 accent-ink" /> Show only those who meet the requirements
        </label>
        {error && <InlineError message={error} />}
        {results.status === "error" && <InlineError message={results.error.message} onRetry={results.reload} />}
        {!results.data ? results.status === "loading" && <Loading label="Searching" /> : rows.length === 0 ? (
          <p className="text-[14px] text-stone-600">{search ? "Nobody matches that search." : "No discoverable candidates yet."}</p>
        ) : (
          <PeopleList>
            {rows.map((row) => (
              <PersonRow
                key={row.id}
                person={{ name: row.full_name, headline: row.headline, institution: row.institution, degree: row.degree, skills: row.skills || [] }}
                action={<button type="button" disabled={inviting === row.id} onClick={() => invite(row)} className="btn-secondary">Invite</button>}
              >
                {!row.eligible && <EligibilityNote theirs eligible={false} reasons={row.reasons} />}
              </PersonRow>
            ))}
          </PeopleList>
        )}
      </div>
    </Drawer>
  );
}
