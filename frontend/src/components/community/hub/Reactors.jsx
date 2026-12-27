// Who reacted to a post or a comment, newest first, and with what.
import { useState } from "react";
import { Drawer, FilterPills, RowList } from "@/components/app/primitives";
import { InlineError, Loading } from "@/components/community/communityParts";
import { communityHubApi } from "@/api/communityHubApi";
import { useRemote } from "@/hooks/useRemote";
import { ago, hubErrorText, reactionOf, REACTIONS } from "@/lib/communityHub";
import { useHub } from "./HubContext";
import { PersonAvatar, PersonName } from "./parts";

/** `type` is "post" or "comment"; `total` is how many reactions there are (the server lists the newest 200). */
export default function Reactors({ type, id, total, onClose }) {
  const { communityId, openProfile } = useHub();
  const remote = useRemote((o) => communityHubApi.reactors(communityId, type, id, o), [communityId, type, id]);
  const [kind, setKind] = useState("all");
  const rows = remote.data || [];
  const kinds = REACTIONS.map((r) => ({ ...r, count: rows.filter((row) => row.kind === r.value).length })).filter((r) => r.count > 0);
  const shown = kind === "all" ? rows : rows.filter((row) => row.kind === kind);

  return (
    <Drawer title="Reactions" subtitle={`${total} ${total === 1 ? "person" : "people"}`} onClose={onClose}>
      {remote.status === "error" && <InlineError message={hubErrorText(remote.error)} onRetry={remote.reload} />}
      {!remote.data && remote.status !== "error" && <Loading label="Loading reactions" />}
      {remote.data && rows.length === 0 && <p className="text-[14px] text-stone-500">Nobody has reacted yet.</p>}
      {rows.length > 0 && (
        <div className="space-y-4">
          {kinds.length > 1 && (
            <FilterPills
              label="Kind of reaction"
              value={kind}
              onChange={setKind}
              options={[{ value: "all", label: `All ${rows.length}` }, ...kinds.map((r) => ({ value: r.value, label: <><span aria-hidden="true">{r.emoji}</span> {r.label} {r.count}</> }))]}
            />
          )}
          <RowList aria-label="People who reacted">
            {shown.map(({ user, kind: value, createdAt }) => (
              <li key={user.id} className="relative flex min-h-[64px] items-center gap-3 px-4 py-3 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-stone-50">
                <PersonAvatar person={user} size={40} />
                <div className="min-w-0 flex-1">
                  <PersonName person={user} />
                  <p className="truncate text-[13px] leading-5 text-stone-500">{user.headline || ago(createdAt)}</p>
                </div>
                <span className="shrink-0 text-[20px] leading-6" title={reactionOf(value)?.label}><span aria-hidden="true">{reactionOf(value)?.emoji}</span><span className="sr-only">{reactionOf(value)?.label}</span></span>
                <button type="button" onClick={() => { onClose(); openProfile(user.id); }} aria-label={`View ${user.fullName}`} className="absolute inset-0 rounded-2xl focus-visible:!outline-offset-[-2px]" />
              </li>
            ))}
          </RowList>
          {total > rows.length && <p className="text-[13px] leading-5 text-stone-500">Showing the newest {rows.length}.</p>}
        </div>
      )}
    </Drawer>
  );
}
