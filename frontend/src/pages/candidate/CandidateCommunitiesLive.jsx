// Talent communities, candidate side (Module 12). What I can discover with my eligibility on each
// row, what I belong to, invitations waiting for me, and the feed of a community I am in.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, RefreshCw } from "lucide-react";
import { Card, Drawer, EmptyState, FormField, PageHeader, SearchField, Tabs } from "@/components/app/primitives";
import {
  CommunityStatusBadge,
  EligibilityNote,
  ErrorPanel,
  FilterChips,
  InlineError,
  JoinModeBadge,
  Loading,
  StateBadge,
} from "@/components/community/communityParts";
import { candidateCommunitiesApi } from "@/api/candidateCommunitiesApi";
import { useDebounced } from "@/hooks/useDebounced";
import { useRemote } from "@/hooks/useRemote";
import { LIMITS } from "@/lib/communityMap";
import { formatDate, relativeTime } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";
import CompanyMark from "@/components/shared/CompanyMark";

export default function CandidateCommunitiesLive() {
  const [tab, setTab] = useState("discover");
  const [version, setVersion] = useState(0);
  const invitations = useRemote((o) => candidateCommunitiesApi.invitations(o), [version]);
  const waiting = invitations.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Communities"
        subtitle="Groups where companies share internships and roles with members only."
        actions={
          <>
            <Link to="/candidate/community-messages" className="btn-secondary">Private messages</Link>
            <button type="button" onClick={() => setVersion((v) => v + 1)} aria-label="Refresh communities" className="btn-icon">
              <RefreshCw size={16} />
            </button>
          </>
        }
      />

      {waiting.length > 0 && (
        <section aria-label="Invitations waiting" className="space-y-3">
          {waiting.map((invitation) => (
            <InvitationCard key={invitation.id} invitation={invitation} onDone={() => setVersion((v) => v + 1)} />
          ))}
        </section>
      )}

      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "discover", label: "Discover" },
          { value: "mine", label: "Mine" },
        ]}
      />

      {tab === "discover" ? (
        <Discover key={version} onJoined={() => setVersion((v) => v + 1)} />
      ) : (
        <Mine key={version} onLeft={() => setVersion((v) => v + 1)} />
      )}
    </div>
  );
}

function InvitationCard({ invitation, onDone }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const community = invitation.community;

  const act = async (what) => {
    setBusy(what);
    setError("");
    try {
      if (what === "accept") {
        await candidateCommunitiesApi.accept(invitation.id);
        toast({ title: "You joined", message: `${community?.name || "The community"} is yours to browse now.` });
      } else {
        await candidateCommunitiesApi.decline(invitation.id);
        toast({ title: "Invitation declined" });
      }
      onDone();
    } catch (problem) {
      setError(problem.code === "expired" || problem.status === 410 ? "That invitation has expired." : problem.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="rounded-2xl border border-brand bg-brand-soft p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-semibold leading-6 text-ink">{community?.name}</h2>
          <p className="text-[14px] leading-6 text-stone-700">{community?.companyName} invited you to join.{community?.mission ? ` ${community.mission}` : ""}</p>
          {invitation.message && <p className="mt-2 border-l-2 border-brand pl-3 text-[14px] leading-6 text-stone-700">{invitation.message}</p>}
          {invitation.expiresAt && <p className="mt-2 text-[13px] leading-5 text-stone-600">Expires {formatDate(invitation.expiresAt)}</p>}
          {community && <EligibilityNote eligible={community.eligible} reasons={community.reasons} className="mt-3" />}
        </div>
        <div className="flex shrink-0 gap-2 [&>button]:grow">
          <button type="button" disabled={Boolean(busy)} onClick={() => act("accept")} className="btn-primary">Join</button>
          <button type="button" disabled={Boolean(busy)} onClick={() => act("decline")} className="btn-secondary">Decline</button>
        </div>
      </div>
      {error && <InlineError message={error} />}
    </div>
  );
}

/** One community in the grid. The way in or out of it sits at the bottom, on one line across the row. */
function CommunityCard({ community, badges, about, action }) {
  return (
    <Card as="li" className="flex flex-col p-5">
      <div className="flex items-start gap-3">
        <CompanyMark name={community.companyName} logo={community.companyLogo} size={44} />
        <div className="mr-auto min-w-0">
          <h2 className="text-[16px] font-semibold leading-6 text-ink [overflow-wrap:anywhere]">{community.name}</h2>
          <p className="text-[13px] leading-5 text-stone-500">{community.companyName}</p>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1.5">{badges}</div>
      </div>
      <p className="mt-3 line-clamp-3 text-[14px] leading-6 text-stone-700">{community.mission}</p>
      <div className="mt-4 space-y-3">{about}</div>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">{action}</div>
    </Card>
  );
}

const members = (n) => `${n} ${n === 1 ? "member" : "members"}`;

function Discover({ onJoined }) {
  const [query, setQuery] = useState("");
  const [asking, setAsking] = useState(null);
  const [version, setVersion] = useState(0);
  const search = useDebounced(query);
  const list = useRemote((o) => candidateCommunitiesApi.discover({ q: search, pageSize: 50 }, o), [search, version]);
  const rows = list.data?.results || [];

  if (list.status === "error" && !list.data) return <ErrorPanel message={list.error.message} onRetry={list.reload} />;

  return (
    <div className="space-y-4">
      <SearchField value={query} onChange={setQuery} placeholder="Search communities" className="sm:max-w-sm" />
      {list.status === "loading" && !list.data ? (
        <Loading label="Loading communities" />
      ) : rows.length === 0 ? (
        <EmptyState
          title={search ? "Nothing matches" : "No communities to discover yet"}
          message={search ? "Try a different search." : "Companies have not opened any communities you can ask to join. Turn on “let companies find me” in Settings → Privacy so they can invite you."}
          action={<Link to="/candidate/settings" className="btn-secondary">Privacy settings</Link>}
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {rows.map((row) => (
            <CommunityCard
              key={row.id}
              community={row}
              badges={<>{row.state === "none" && <JoinModeBadge joinMode={row.joinMode} />}<StateBadge state={row.state} /></>}
              about={(
                <>
                  <FilterChips filters={row.filters} />
                  <p className="text-[13px] leading-5 text-stone-500">{members(row.memberCount)}</p>
                  <EligibilityNote eligible={row.eligible} reasons={row.reasons} />
                </>
              )}
              action={row.state === "member" ? (
                <Link to={`/candidate/communities/${row.id}`} className="btn-secondary">Open community</Link>
              ) : row.state === "pending_request" ? (
                <p className="text-[14px] leading-6 text-stone-600">Your request is with the company.</p>
              ) : row.state === "invited" ? (
                <p className="text-[14px] leading-6 text-stone-600">You have an invitation above.</p>
              ) : (
                <button type="button" onClick={() => setAsking(row)} className="btn-primary">Ask to join</button>
              )}
            />
          ))}
        </ul>
      )}
      {list.status === "error" && <InlineError message={list.error.message} onRetry={list.reload} />}
      {asking && (
        <JoinDialog
          community={asking}
          onClose={() => setAsking(null)}
          onDone={() => { setAsking(null); setVersion((v) => v + 1); onJoined(); }}
        />
      )}
    </div>
  );
}

/**
 * Asking to join. Eligible: 201 and a request waiting. **Not eligible: 200** with the reasons,
 * which is an answer and not an error — the requirements are shown and nothing is sent again.
 */
function JoinDialog({ community, onClose, onDone }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState(null);
  const [error, setError] = useState("");

  const send = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await candidateCommunitiesApi.join(community.id, message);
      if (result.status === "auto_rejected") {
        setRefused(result);
        return;
      }
      toast({ title: "Request sent", message: "The company will review it and you will hear back." });
      onDone();
    } catch (problem) {
      setError(problem.status === 409 ? "You are already a member, or a request is already waiting." : problem.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer title={`Ask to join ${community.name}`} subtitle={community.companyName} onClose={onClose}>
      <div className="space-y-4">
        <FilterChips filters={community.filters} />
        {refused ? (
          <>
            <EligibilityNote eligible={false} reasons={refused.reasons} />
            <p className="text-[14px] leading-6 text-stone-600">Your request was recorded but cannot be approved while these are unmet. Update your profile and try again later.</p>
            <div className="flex gap-2">
              <Link to="/candidate/profile" className="btn-primary">Update my profile</Link>
              <button type="button" onClick={onDone} className="btn-secondary">Close</button>
            </div>
          </>
        ) : (
          <>
            <EligibilityNote eligible={community.eligible} reasons={community.reasons} />
            <FormField label="Message (optional)" htmlFor="join-message">
              <textarea id="join-message" value={message} rows={4} maxLength={LIMITS.message} onChange={(e) => setMessage(e.target.value)} className="field !h-auto py-3" placeholder="Why you would like to join." />
            </FormField>
            {error && <InlineError message={error} />}
            <div className="flex gap-2">
              <button type="button" onClick={send} disabled={busy} className="btn-primary">{busy && <Loader2 size={16} className="animate-spin" />} Send request</button>
              <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            </div>
          </>
        )}
      </div>
    </Drawer>
  );
}

function Mine({ onLeft }) {
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const list = useRemote((o) => candidateCommunitiesApi.mine(o), [version]);
  const rows = list.data || [];

  const leave = async (row) => {
    setBusy(row.id);
    setError("");
    try {
      await candidateCommunitiesApi.leave(row.id);
      toast({ title: `You left ${row.name}` });
      setVersion((v) => v + 1);
      onLeft();
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy("");
    }
  };

  if (list.status === "error" && !list.data) return <ErrorPanel message={list.error.message} onRetry={list.reload} />;

  return (
    <div className="space-y-4">
      {error && <InlineError message={error} />}
      {list.status === "loading" && !list.data ? (
        <Loading label="Loading your communities" />
      ) : rows.length === 0 ? (
        <EmptyState title="You are not in any community yet" message="Ask to join one under Discover, or wait for a company to invite you." />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {rows.map((row) => (
            <CommunityCard
              key={row.id}
              community={row}
              badges={<CommunityStatusBadge status={row.status} />}
              about={<p className="text-[13px] leading-5 text-stone-500">{members(row.memberCount)}{row.joinedAt ? `, you joined ${relativeTime(row.joinedAt)}` : ""}</p>}
              action={(
                <>
                  <Link to={`/candidate/communities/${row.id}`} className="btn-secondary">Open community</Link>
                  <button type="button" disabled={busy === row.id} onClick={() => leave(row)} aria-label={`Leave ${row.name}`} className="btn-ghost">Leave</button>
                </>
              )}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
