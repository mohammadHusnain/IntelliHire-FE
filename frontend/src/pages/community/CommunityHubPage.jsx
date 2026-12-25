// Community 2.0: the hub of one community. Members (candidates) and the community team (company admins and HR managers)
// both land here; the server decides which it is. A feed, a group chat, the member directory and, for the team, the
// reports of members. Live updates arrive over a WebSocket; while it is not connected the page looks again every 20 seconds.
import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Lock, MessageSquare, Radio, ShieldAlert, Users } from "lucide-react";
import { Tabs } from "@/components/admin/primitives";
import { EmptyState, PageHeader } from "@/components/app/primitives";
import { ErrorPanel, Loading } from "@/components/community/communityParts";
import ChatPanel from "@/components/community/hub/ChatPanel";
import FeedPanel from "@/components/community/hub/FeedPanel";
import { HubProvider, createHubBus } from "@/components/community/hub/HubContext";
import { MembersPanel, ProfileDrawer } from "@/components/community/hub/MembersPanel";
import ReportsPanel from "@/components/community/hub/ReportsPanel";
import { communityHubApi } from "@/api/communityHubApi";
import { useCommunityLive } from "@/hooks/useCommunityLive";
import { useRemote } from "@/hooks/useRemote";
import { camel, tabFrom } from "@/lib/communityHub";
import { formatDate } from "@/lib/candidateStats";
import { ROUTES } from "@/config/routes";

const POLL_MS = 20000;

export default function CommunityHubPage() {
  const { communityId } = useParams();
  const [params, setParams] = useSearchParams();
  const meQuery = useRemote((o) => communityHubApi.me(communityId, o), [communityId]);
  const me = meQuery.data;

  if (meQuery.status === "error" && (meQuery.error.status === 404 || !me)) {
    const closed = meQuery.error.status === 404;
    return closed ? (
      <EmptyState
        icon={Users}
        title="This community is not open to you"
        message="You are not a member any more, or it has been removed."
        action={<Link to={me?.role === "team" ? ROUTES.COMPANY.COMMUNITY : "/candidate/communities"} className="btn-primary">Back to communities</Link>}
      />
    ) : (
      <ErrorPanel message={meQuery.error.message} onRetry={meQuery.reload} />
    );
  }
  if (!me) return <Loading label="Opening the community" />;

  return <Hub key={communityId} communityId={communityId} me={me} params={params} setParams={setParams} reloadMe={meQuery.reload} />;
}

function Hub({ communityId, me, params, setParams, reloadMe }) {
  const isTeam = me.role === "team";
  const tab = tabFrom(params.get("tab"), isTeam);
  const [profileId, setProfileId] = useState("");
  const [unread, setUnread] = useState(me.unreadChat);
  const bus = useMemo(() => createHubBus(), []);

  const live = useCommunityLive(
    (message) => {
      const event = { event: message.event, data: camel(message.data || {}) };
      if (event.data.communityId && event.data.communityId !== communityId) return;
      if (event.event === "chat.message" && tab !== "chat" && event.data.message?.sender?.id !== me.userId) setUnread((n) => Math.min(n + 1, 100));
      if (event.event === "membership.revoked" || event.event === "community.removed") reloadMe();
      bus.publish(event);
    },
    { enabled: true },
  );

  // not live: look again on a timer
  useEffect(() => {
    if (live.state === "live") return undefined;
    const timer = setInterval(() => bus.publish({ event: "poll", data: {} }), POLL_MS);
    return () => clearInterval(timer);
  }, [live.state, bus]);

  const restriction = me.restriction;
  const readOnly = me.readOnly;
  const canWrite = !readOnly && !restriction;
  const writeNotice = readOnly
    ? "This community is archived, so it is read-only."
    : restriction
      ? `The community team has restricted your account${restriction.until ? ` until ${formatDate(new Date(restriction.until).getTime())}` : ""}, so you can read but not post, comment or chat.${restriction.reason ? ` Reason: ${restriction.reason}` : ""}`
      : "";

  const value = { communityId, me, isTeam, canWrite, writeNotice, bus, openProfile: (id) => id && setProfileId(id) };
  const select = (next) => {
    const copy = new URLSearchParams(params);
    copy.set("tab", next);
    copy.delete("post");
    setParams(copy, { replace: true });
    if (next === "chat") setUnread(0);
  };

  const back = isTeam ? ROUTES.COMPANY.COMMUNITY : "/candidate/communities";

  return (
    <HubProvider value={value}>
      <div className="space-y-5">
        <PageHeader
          eyebrow={isTeam ? "Community team" : "Talent community"}
          title={me.community.name}
          subtitle={me.community.company}
          actions={
            <Link to={back} className="btn-secondary"><ArrowLeft size={16} /> All communities</Link>
          }
        />

        <div className="flex flex-wrap items-center gap-3 text-[12px] text-stone-500" role="status">
          <span className="flex items-center gap-1.5">
            <Radio size={13} className={live.state === "live" ? "text-emerald-600" : "text-stone-400"} />
            {live.state === "live" ? "Live" : live.state === "connecting" ? "Connecting…" : "Not live: refreshing every 20 seconds"}
          </span>
          {!isTeam && <Link to="/candidate/community-messages" className="flex items-center gap-1.5 font-semibold text-brand hover:underline"><MessageSquare size={13} /> Private messages</Link>}
        </div>

        {readOnly && (
          <div role="status" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900">
            <Lock size={15} className="mt-0.5 shrink-0" /> {writeNotice}
          </div>
        )}
        {!readOnly && restriction && (
          <div role="status" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900">
            <ShieldAlert size={15} className="mt-0.5 shrink-0" /> {writeNotice}
          </div>
        )}

        <Tabs
          value={tab}
          onChange={select}
          options={[
            { value: "feed", label: "Feed" },
            { value: "chat", label: "Chat", count: unread, alert: true },
            { value: "members", label: "Members" },
            ...(isTeam ? [{ value: "reports", label: "Reports" }] : []),
          ]}
        />

        {tab === "feed" && <FeedPanel focusPostId={params.get("post") || ""} />}
        {tab === "chat" && <ChatPanel onRead={() => setUnread(0)} />}
        {tab === "members" && <MembersPanel />}
        {tab === "reports" && isTeam && <ReportsPanel />}
      </div>
      {profileId && <ProfileDrawer userId={profileId} onClose={() => setProfileId("")} />}
    </HubProvider>
  );
}
