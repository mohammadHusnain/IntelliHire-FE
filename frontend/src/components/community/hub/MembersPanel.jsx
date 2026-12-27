// The member directory and a person's profile: who is here, what they share, and what I can do about them.
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Badge, Drawer, EmptyState, FactList, FormField, Notice, RowList, SearchField, SettingList, SettingRow } from "@/components/app/primitives";
import { InlineError, Loading } from "@/components/community/communityParts";
import { communityHubApi, directMessagesApi } from "@/api/communityHubApi";
import { ago, hubErrorText } from "@/lib/communityHub";
import { useDebounced } from "@/hooks/useDebounced";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";
import { useHub } from "./HubContext";
import { PersonAvatar, PersonName, ReasonDrawer } from "./parts";

/** A member decides whether the others can find them. The community team is always listed, so it has no such switch. */
function ShowMe() {
  const { communityId, listed, setListed } = useHub();
  const [busy, setBusy] = useState(false);

  const change = async (next) => {
    setBusy(true);
    try {
      setListed((await communityHubApi.setDirectory(communityId, next)).showInDirectory);
      toast({ title: next ? "Members can find you again" : "You are hidden from the member list" });
    } catch (problem) {
      toast({ title: hubErrorText(problem), type: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingList>
      <SettingRow
        title="Show me in the member list"
        description={listed ? "Other members can find you here and open your profile." : "Other members cannot find you here or open your profile. The community team still can, and your posts keep your name."}
        checked={listed}
        disabled={busy}
        onChange={change}
      />
    </SettingList>
  );
}

export function MembersPanel() {
  const { communityId, isTeam, listed, openProfile } = useHub();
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
  }, [communityId, q, listed]);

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
      {!isTeam && <ShowMe />}
      <SearchField value={query} onChange={setQuery} placeholder="Search members by name or headline" />
      {error && <InlineError message={error} />}
      {rows === null && !error ? (
        <Loading label="Loading members" />
      ) : rows?.length === 0 ? (
        <EmptyState title={q ? "Nobody matches" : "No members to show"} message={q ? "Try a different name." : "Members who hide themselves from the directory are not listed."} />
      ) : (
        <RowList aria-label="Members">
          {rows?.map((p) => (
            <li key={p.id} className="relative flex min-h-[64px] items-center gap-3 px-4 py-3 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-stone-50 sm:px-5">
              <PersonAvatar person={p} size={40} />
              <div className="min-w-0 flex-1">
                <PersonName person={p} />
                {(p.headline || p.role !== "team") && <p className="truncate text-[13px] leading-5 text-stone-500">{p.headline || "Member"}</p>}
              </div>
              {p.joinedAt && <span className="hidden shrink-0 text-[13px] text-stone-500 sm:block">Joined {ago(p.joinedAt)}</span>}
              <button type="button" onClick={() => openProfile(p.id)} className="quiet-link w-12 shrink-0 text-right after:absolute after:inset-0 after:content-['']" aria-label={`View ${p.fullName}`}>View</button>
            </li>
          ))}
        </RowList>
      )}
      {hasNext && <button type="button" onClick={more} className="btn-secondary w-full">Show more</button>}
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

  const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const talk = !isMe && me.role === "member" && person?.role !== "team";
  const until = person?.restriction?.until;

  return (
    <Drawer
      title={person?.fullName || "Member"}
      subtitle={person ? (person.role === "team" ? `${person.label || "Community"} team` : person.headline) : ""}
      accent={person && <PersonAvatar person={person} size={48} />}
      onClose={onClose}
    >
      {error && <InlineError message={error} />}
      {!person && !error && <Loading label="Loading profile" />}
      {person && (
        <div className="space-y-6">
          {isTeam && person.restriction?.active && (
            <Notice tone="warning" title="Restricted">{person.restriction.reason} {until ? `Until ${formatDate(new Date(until).getTime())}.` : "Until you lift it."}</Notice>
          )}
          {person.role === "team" && <p className="text-[14px] leading-6 text-stone-600">Speaks for {person.label || "the company"} in this community.</p>}
          {person.bio && <p className="whitespace-pre-line text-[14px] leading-6 text-stone-600">{person.bio}</p>}
          <FactList
            items={[
              ["Lives in", person.location],
              ["Studied", [person.degree, person.institution].filter(Boolean).join(", ")],
              ["Joined", person.joinedAt && formatDate(new Date(person.joinedAt).getTime())],
              ["Wrote here", person.role !== "team" && `${count(person.counts.posts, "post")}, ${count(person.counts.comments, "comment")}`],
            ]}
          />
          {person.skills?.length > 0 && (
            <div className="flex flex-wrap gap-1.5">{person.skills.slice(0, 12).map((s) => <Badge key={s}>{s}</Badge>)}</div>
          )}

          {talk && (
            <div className="space-y-3 border-t border-[var(--line)] pt-6">
              {person.canMessage ? (
                <>
                  <FormField label={`Send ${person.fullName.split(" ")[0]} a private message`} htmlFor="hello">
                    <textarea id="hello" value={hello} onChange={(e) => setHello(e.target.value)} rows={3} maxLength={me.limits?.dmChars || 2000} className="field !h-auto py-2.5" placeholder="Say hello" />
                  </FormField>
                  <button type="button" onClick={startChat} disabled={busy === "message" || !hello.trim()} className="btn-primary">
                    {busy === "message" && <Loader2 size={16} className="animate-spin" />} Send message
                  </button>
                </>
              ) : (
                <p className="text-[14px] text-stone-600">{person.blocked ? "You blocked this person." : "You cannot message this person."}</p>
              )}
              <button type="button" onClick={toggleBlock} disabled={busy === "block"} className="btn-ghost -ml-3 !flex">{person.blocked ? "Unblock this person" : "Block this person"}</button>
            </div>
          )}

          {isTeam && person.role !== "team" && (
            <div className="border-t border-[var(--line)] pt-6">
              <p className="mb-3 text-[14px] leading-6 text-stone-600">A restricted member can read but not post, comment, react or chat.</p>
              {person.restriction?.active ? (
                <button type="button" onClick={unrestrict} disabled={busy === "unrestrict"} className="btn-secondary">Lift the restriction</button>
              ) : (
                <button type="button" onClick={() => setDialog("restrict")} className="btn-secondary">Restrict this member</button>
              )}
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
          danger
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
