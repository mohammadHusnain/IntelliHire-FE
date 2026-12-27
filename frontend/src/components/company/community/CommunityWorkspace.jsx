import { useState } from "react";
import { Link } from "react-router-dom";
import { ActionDialog, ActionMenu, Card, CardHeader, FactList, PageHeader, SideLayout, Tabs } from "@/components/app/primitives";
import { CommunityStatusBadge, FilterChips, InlineError } from "@/components/community/communityParts";
import { communitiesApi } from "@/api/communitiesApi";
import { useRemote } from "@/hooks/useRemote";
import { reasonError } from "@/lib/communityMap";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";
import CommunityForm from "./CommunityForm";
import InvitationsTab from "./InvitationsTab";
import MembersTab from "./MembersTab";
import PostsTab from "./PostsTab";
import RequestsTab from "./RequestsTab";

/** One community: its members, the requests and invitations (for whoever may manage it) and its posts. */
export default function CommunityWorkspace({ community: row, manage, back, onBack, onChanged: onListChanged }) {
  const [tab, setTab] = useState("members");
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  // The community as the server has it now (GET /company/communities/<id>/); the list row shows until it arrives.
  const detail = useRemote((o) => communitiesApi.get(row.id, o), [row.id, version]);
  const community = detail.data || row;
  const active = community.status === "active";
  const onChanged = () => {
    setVersion((v) => v + 1);
    onListChanged();
  };

  const act = async (run, message) => {
    setBusy(true);
    setError("");
    try {
      await run();
      toast({ title: message });
      onChanged();
      if (dialog === "remove") onBack();
    } catch (problem) {
      setError(problem.message);
    } finally {
      setDialog("");
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <CommunityForm
        title={`Edit ${community.name}`}
        initial={community}
        onCancel={() => setEditing(false)}
        onSave={async (body) => {
          await communitiesApi.update(community.id, body);
          toast({ title: "Community saved", message: "Existing members keep their place whatever the new requirements say." });
          setEditing(false);
          onChanged();
        }}
      />
    );
  }

  return (
    <div>
      <PageHeader
        back={{ to: back, label: "All communities" }}
        title={community.name}
        subtitle={community.mission}
        actions={
          <>
            {community.status !== "removed" && <Link to={`/company/community/${community.id}/hub`} className="btn-primary">Open community hub</Link>}
            {manage && (
              <ActionMenu
                label="More actions"
                items={[
                  active && { label: "Edit", onSelect: () => setEditing(true) },
                  active && { label: "Archive", onSelect: () => setDialog("archive") },
                  { label: "Remove community", danger: true, onSelect: () => setDialog("remove") },
                ]}
              />
            )}
          </>
        }
      />
      {error && <InlineError message={error} />}

      <SideLayout
        side={
          <Card className="p-5">
            <CardHeader title="About" action={<CommunityStatusBadge status={community.status} />} />
            <FactList className="mt-4" items={[["Members", community.memberCount], ["Joining", community.joinMode === "invite_only" ? "Invite only" : "By request"], ["Created", formatDate(community.createdAt)]]} />
            {community.description && <p className="mt-4 whitespace-pre-line border-t border-[var(--line)] pt-4 text-[14px] leading-6 text-stone-600 [overflow-wrap:anywhere]">{community.description}</p>}
            <div className="mt-4 border-t border-[var(--line)] pt-4">
              <p className="mb-2 text-[13px] font-medium text-ink">Who may join</p>
              <FilterChips filters={community.filters} />
              <p className="mt-2 text-[13px] leading-5 text-stone-500">Existing members are never removed when this changes.</p>
            </div>
            {community.status === "archived" && <p className="mt-4 text-[13px] leading-5 text-amber-800">Archived: hidden from discovery and closed to new joins. Members and posts stay readable.</p>}
          </Card>
        }
      >
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: "members", label: "Members" },
            ...(manage ? [{ value: "requests", label: "Requests" }, { value: "invitations", label: "Invitations" }] : []),
            { value: "posts", label: "Posts" },
          ]}
        />
        {tab === "members" && <MembersTab community={community} manage={manage} onChanged={onChanged} />}
        {tab === "requests" && manage && <RequestsTab community={community} onChanged={onChanged} />}
        {tab === "invitations" && manage && <InvitationsTab community={community} />}
        {tab === "posts" && <PostsTab community={community} manage={manage} />}
      </SideLayout>

      {dialog === "archive" && (
        <ActionDialog
          title={`Archive ${community.name}?`}
          message="It disappears from discovery and takes no new members. Members and posts stay readable, and you can still remove it later."
          confirmLabel="Archive"
          busy={busy}
          onConfirm={() => act(() => communitiesApi.archive(community.id), "Community archived")}
          onClose={() => !busy && setDialog("")}
        />
      )}
      {dialog === "remove" && (
        <ActionDialog
          title={`Remove ${community.name}?`}
          message="Members are emailed once and nobody can open the posts again. Nothing is deleted, so the history stays. Give a reason."
          confirmLabel="Remove"
          tone="danger"
          requireReason
          busy={busy}
          onConfirm={(reason) => {
            const problem = reasonError(reason);
            if (problem) return setError(problem);
            return act(() => communitiesApi.remove(community.id, reason), "Community removed");
          }}
          onClose={() => !busy && setDialog("")}
        />
      )}
    </div>
  );
}
