// The member directory and a person's profile: who is here, what they share, and what I can do about them.
import { useEffect, useState } from "react";
import { Ban, Loader2, MessageSquare, ShieldAlert, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Drawer, SearchField } from "@/components/admin/primitives";
import { Badge, Card, EmptyState } from "@/components/app/primitives";
import { InlineError, Loading } from "@/components/community/communityParts";
import { communityHubApi, directMessagesApi } from "@/api/communityHubApi";
import { ago, hubErrorText } from "@/lib/communityHub";
import { useDebounced } from "@/hooks/useDebounced";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";
import { useHub } from "./HubContext";
import { PersonAvatar, PersonName, ReasonDrawer } from "./parts";

export function MembersPanel() {
  const { communityId, openProfile } = useHub();
  const [query, setQuery] = useState("");
  const q = useDebounced(query);
  const [rows, setRows] = useState(null);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    communityHubApi
      .members(communityId, { q, page: 1 })
      .then((data) => {
        if (!live) return;
        setRows(data.results);
        setHasNext(data.hasNext);
        setPage(1);
        setError("");
      })
      .catch((e) => live && setError(hubErrorText(e)));
    return () => {
      live = false;
    };
  }, [communityId, q]);

  const more = async () => {
    try {
      const data = await communityHubApi.members(communityId, { q, page: page + 1 });
      setRows((current) => [...current, ...data.results.filter((r) => !current.some((x) => x.id === r.id))]);
      setHasNext(data.hasNext);
      setPage(page + 1);
    } catch (e) {
      setError(hubErrorText(e));
    }
  };

  return (
    <div className="space-y-4">
      <SearchField value={query} onChange={setQuery} placeholder="Search members by name or headline" />
      {error && <InlineError message={error} />}
      {rows === null && !error ? (
        <Loading label="Loading members" />
      ) : rows?.length === 0 ? (
        <EmptyState icon={Users} title={q ? "Nobody matches" : "No members to show"} message={q ? "Try a different name." : "Members who hide themselves from the directory are not listed."} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2" aria-label="Members">
          {rows?.map((p) => (
            <li key={p.id}>
              <Card className="flex items-center gap-3 p-3">
                <PersonAvatar person={p} size={42} />
                <div className="min-w-0 flex-1">
                  <PersonName person={p} />
                  <p className="truncate text-[12px] text-stone-500">{p.role === "team" ? p.label : p.headline || "Member"}</p>
                  {p.joinedAt && <p className="text-[11px] text-stone-400">Joined {ago(p.joinedAt)}</p>}
                </div>
                <button type="button" onClick={() => openProfile(p.id)} className="btn-secondary !h-8 !px-3 text-[12px]" aria-label={`View ${p.fullName}`}>View</button>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {hasNext && <button type="button" onClick={more} className="btn-secondary mx-auto block">Show more</button>}
    </div>
  );
}

/** A person's profile in this community. Never an email, a phone number or a CV. */
export function ProfileDrawer({ userId, onClose }) {
  const { communityId, isTeam, me } = useHub();
  const navigate = useNavigate();
  const [person, setPerson] = useState(null);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState("");
  const [busy, setBusy] = useState("");
  const [hello, setHello] = useState("");
  const isMe = userId === me.userId;

  useEffect(() => {
    let live = true;
    communityHubApi
      .member(communityId, userId)
      .then((data) => live && setPerson(data))
      .catch((e) => live && setError(e.status === 404 ? "This person is not listed in the community." : hubErrorText(e)));
    return () => {
      live = false;
    };
  }, [communityId, userId]);

  const toggleBlock = async () => {
    setBusy("block");
    try {
      if (person.blocked) await directMessagesApi.unblock(userId);
      else await directMessagesApi.block(userId);
      setPerson((p) => ({ ...p, blocked: !p.blocked, canMessage: p.blocked ? true : false }));
      toast({ title: person.blocked ? "Unblocked" : "Blocked", message: person.blocked ? "" : "Neither of you can message the other." });
    } catch (e) {
      setError(hubErrorText(e));
    } finally {
      setBusy("");
    }
  };

  const startChat = async () => {
    if (!hello.trim()) return;
    setBusy("message");
    try {
      const result = await directMessagesApi.start(userId, hello.trim());
      navigate(`/candidate/community-messages?thread=${result.threadId}`);
    } catch (e) {
      setError(hubErrorText(e));
      setBusy("");
    }
  };

  const unrestrict = async () => {
    setBusy("unrestrict");
    try {
      setPerson(await communityHubApi.unrestrict(communityId, userId));
      toast({ title: "Restriction lifted" });
    } catch (e) {
      setError(hubErrorText(e));
    } finally {
      setBusy("");
    }
  };

  return (
    <Drawer title={person?.fullName || "Member"} subtitle={person ? (person.role === "team" ? `Community team · ${person.label}` : person.headline) : ""} onClose={onClose}>
      {error && <InlineError message={error} />}
      {!person && !error && <Loading label="Loading profile" />}
      {person && (
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <PersonAvatar person={person} size={64} />
            <div className="min-w-0">
              <PersonName person={person} />
              {person.location && <p className="text-[12.5px] text-stone-500">{person.location}</p>}
              {person.joinedAt && <p className="text-[12px] text-stone-400">Joined {formatDate(new Date(person.joinedAt).getTime())}</p>}
            </div>
          </div>

          {person.bio && <p className="whitespace-pre-line text-[13px] leading-relaxed text-stone-600">{person.bio}</p>}
          {(person.institution || person.degree) && <p className="text-[12.5px] text-stone-600">{[person.institution, person.degree].filter(Boolean).join(" · ")}</p>}
          {person.skills?.length > 0 && (
            <div className="flex flex-wrap gap-1.5">{person.skills.slice(0, 12).map((s) => <Badge key={s} tone="neutral">{s}</Badge>)}</div>
          )}
          {person.role !== "team" && (
            <p className="text-[12.5px] text-stone-500">{person.counts.posts} {person.counts.posts === 1 ? "post" : "posts"} · {person.counts.comments} {person.counts.comments === 1 ? "comment" : "comments"} here</p>
          )}

          {isTeam && person.restriction?.active && (
            <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[12.5px] text-amber-900">
              <p className="flex items-center gap-1.5 font-semibold"><ShieldAlert size={14} /> Restricted</p>
              <p className="mt-1">{person.restriction.reason}</p>
              <p className="mt-0.5 text-amber-800">{person.restriction.until ? `Until ${formatDate(new Date(person.restriction.until).getTime())}` : "Until you lift it"}</p>
            </div>
          )}

          {!isMe && me.role === "member" && person.role !== "team" && (
            <div className="space-y-2 border-t border-[var(--line)] pt-4">
              {person.canMessage ? (
                <>
                  <label className="block text-[12.5px] font-semibold text-stone-600">
                    Send {person.fullName.split(" ")[0]} a private message
                    <textarea value={hello} onChange={(e) => setHello(e.target.value)} rows={3} maxLength={me.limits?.dmChars || 2000} className="field mt-1.5 !h-auto py-2.5" placeholder="Say hello" />
                  </label>
                  <button type="button" onClick={startChat} disabled={busy === "message" || !hello.trim()} className="btn-primary !h-9 text-[13px] disabled:opacity-50">
                    {busy === "message" ? <Loader2 size={15} className="animate-spin" /> : <MessageSquare size={15} />} Send message
                  </button>
                </>
              ) : (
                <p className="text-[12.5px] text-stone-500">{person.blocked ? "You blocked this person." : "You cannot message this person."}</p>
              )}
              <button type="button" onClick={toggleBlock} disabled={busy === "block"} className="flex items-center gap-1.5 text-[12.5px] font-semibold text-stone-500 hover:text-red-700 disabled:opacity-50">
                <Ban size={14} /> {person.blocked ? "Unblock this person" : "Block this person"}
              </button>
            </div>
          )}

          {isTeam && person.role !== "team" && (
            <div className="border-t border-[var(--line)] pt-4">
              {person.restriction?.active ? (
                <button type="button" onClick={unrestrict} disabled={busy === "unrestrict"} className="btn-secondary !h-9 text-[13px] disabled:opacity-50">Lift the restriction</button>
              ) : (
                <button type="button" onClick={() => setDialog("restrict")} className="btn-secondary !h-9 text-[13px]"><ShieldAlert size={14} /> Restrict this member</button>
              )}
              <p className="mt-2 text-[11.5px] text-stone-400">A restricted member can read but not post, comment, react or chat.</p>
            </div>
          )}
        </div>
      )}

      {dialog === "restrict" && (
        <ReasonDrawer
          title="Restrict this member"
          subtitle={person.fullName}
          intro="They are told why, and for how long. They can still read and delete their own content."
          placeholder="Why are you restricting them?"
          confirmLabel="Restrict"
          withDays
          onClose={() => setDialog("")}
          onSubmit={async ({ reason, days }) => {
            setPerson(await communityHubApi.restrict(communityId, userId, { reason, days }));
            toast({ title: "Member restricted" });
            setDialog("");
          }}
        />
      )}
    </Drawer>
  );
}
