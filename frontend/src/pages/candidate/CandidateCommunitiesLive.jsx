// Talent communities, candidate side (Module 12). What I can discover with my eligibility on each
// row, what I belong to, invitations waiting for me, and the feed of a community I am in.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Mail, MessageSquare, RefreshCw, Send, Users, X } from "lucide-react";
import { Drawer, SearchField, Tabs } from "@/components/admin/primitives";
import { Card, EmptyState, PageHeader } from "@/components/app/primitives";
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

export default function CandidateCommunitiesLive() {
  const [tab, setTab] = useState("discover");
  const [version, setVersion] = useState(0);
  const invitations = useRemote((o) => candidateCommunitiesApi.invitations(o), [version]);
  const waiting = invitations.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Talent communities"
        title={<>Your <em>communities</em></>}
        subtitle="Groups where companies share internships and roles with members only."
        actions={
          <>
            <Link to="/candidate/community-messages" className="btn-secondary"><MessageSquare size={16} /> Private messages</Link>
            <button type="button" onClick={() => setVersion((v) => v + 1)} aria-label="Refresh communities" className="icon-btn flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--line)] text-stone-500 hover:bg-stone-50">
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
    <Card className="border-brand/30 bg-brand-soft/40 p-5">
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand"><Mail size={18} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-brand">Invitation</p>
          <h2 className="mt-0.5 text-[16px] font-semibold text-ink">{community?.name}</h2>
          <p className="text-[12.5px] text-stone-600">{community?.companyName}{community?.mission ? ` · ${community.mission}` : ""}</p>
          {invitation.message && <p className="mt-2 rounded-xl bg-white p-3 text-[12.5px] text-stone-600">“{invitation.message}”</p>}
          {invitation.expiresAt && <p className="mt-2 text-[11.5px] text-stone-500">Expires {formatDate(invitation.expiresAt)}</p>}
          {community && <EligibilityNote eligible={community.eligible} reasons={community.reasons} className="mt-2" />}
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={Boolean(busy)} onClick={() => act("accept")} className="btn-primary !h-9 text-[12.5px] disabled:opacity-50"><Check size={14} /> Join</button>
          <button type="button" disabled={Boolean(busy)} onClick={() => act("decline")} className="btn-secondary !h-9 text-[12.5px] disabled:opacity-50"><X size={14} /> Decline</button>
        </div>
      </div>
      {error && <InlineError message={error} />}
    </Card>
  );
}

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
      <SearchField value={query} onChange={setQuery} placeholder="Search communities" />
      {list.status === "loading" && !list.data ? (
        <Loading label="Loading communities" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title={search ? "Nothing matches" : "No communities to discover yet"}
          message={search ? "Try a different search." : "Companies have not opened any communities you can ask to join. Turn on “let companies find me” in Settings → Privacy so they can invite you."}
          action={<Link to="/candidate/settings" className="btn-secondary">Privacy settings</Link>}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((row) => (
            <Card key={row.id} className="flex flex-col p-5">
              <div className="flex flex-wrap items-center gap-1.5">
                <JoinModeBadge joinMode={row.joinMode} />
                <StateBadge state={row.state} />
              </div>
              <h2 className="mt-2 text-[16px] font-semibold text-ink">{row.name}</h2>
              <p className="text-[12.5px] text-stone-500">{row.companyName}</p>
              <p className="mt-1.5 line-clamp-3 text-[13px] text-stone-600">{row.mission}</p>
              <div className="mt-3 border-t border-[var(--line)] pt-3">
                <FilterChips filters={row.filters} />
                <p className="mt-2 text-[12px] text-stone-500">{row.memberCount} {row.memberCount === 1 ? "member" : "members"}</p>
                <EligibilityNote eligible={row.eligible} reasons={row.reasons} className="mt-2" />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {row.state === "member" ? (
                  <Link to={`/candidate/communities/${row.id}`} className="btn-secondary !h-9 text-[12.5px]">Open community</Link>
                ) : row.state === "pending_request" ? (
                  <span className="text-[12.5px] text-stone-500">Your request is with the company.</span>
                ) : row.state === "invited" ? (
                  <span className="text-[12.5px] text-brand">You have an invitation above.</span>
                ) : (
                  <button type="button" onClick={() => setAsking(row)} className="btn-primary !h-9 text-[12.5px]"><Send size={14} /> Ask to join</button>
                )}
              </div>
            </Card>
          ))}
        </div>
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
            <p className="text-[12.5px] text-stone-500">Your request was recorded but cannot be approved while these are unmet. Update your profile and try again later.</p>
            <div className="flex gap-2">
              <Link to="/candidate/profile" className="btn-primary">Update my profile</Link>
              <button type="button" onClick={onDone} className="btn-secondary">Close</button>
            </div>
          </>
        ) : (
          <>
            <EligibilityNote eligible={community.eligible} reasons={community.reasons} />
            <label className="block text-[12.5px] font-semibold text-stone-600">
              Message (optional)
              <textarea value={message} rows={4} maxLength={LIMITS.message} onChange={(e) => setMessage(e.target.value)} className="field mt-1.5 !h-auto py-2.5" placeholder="Why you would like to join." />
            </label>
            {error && <InlineError message={error} />}
            <div className="flex gap-2">
              <button type="button" onClick={send} disabled={busy} className="btn-primary disabled:opacity-50"><Send size={15} /> Send request</button>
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
        <EmptyState icon={Users} title="You are not in any community yet" message="Ask to join one under Discover, or wait for a company to invite you." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((row) => (
            <Card key={row.id} className="p-5">
              <div className="flex flex-wrap items-center gap-1.5">
                <CommunityStatusBadge status={row.status} />
                <StateBadge state="member" />
              </div>
              <h2 className="mt-2 text-[16px] font-semibold text-ink">{row.name}</h2>
              <p className="text-[12.5px] text-stone-500">{row.companyName}</p>
              <p className="mt-1.5 line-clamp-2 text-[13px] text-stone-600">{row.mission}</p>
              <p className="mt-2 text-[11.5px] text-stone-400">
                {row.memberCount} {row.memberCount === 1 ? "member" : "members"}
                {row.joinedAt ? ` · you joined ${relativeTime(row.joinedAt)}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link to={`/candidate/communities/${row.id}`} className="btn-primary !h-9 text-[12.5px]">Open community</Link>
                <button type="button" disabled={busy === row.id} onClick={() => leave(row)} className="btn-secondary !h-9 text-[12.5px] disabled:opacity-50">Leave</button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
