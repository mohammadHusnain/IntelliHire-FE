// What members reported in this community (team only). The reporter is never named; the team acts by removing
// the content, which also settles the report. Platform admins see the same reports in their own queue.
import { useEffect, useState } from "react";
import { Flag } from "lucide-react";
import { Badge, Card, EmptyState } from "@/components/app/primitives";
import { InlineError, Loading } from "@/components/community/communityParts";
import { communityHubApi } from "@/api/communityHubApi";
import { ago, hubErrorText } from "@/lib/communityHub";
import { flagStatusLabel, flagStatusTone } from "@/lib/platformMap";
import { toast } from "@/store/toastStore";
import { useHub } from "./HubContext";
import { ReasonDrawer } from "./parts";

const KIND = { post: "Post", comment: "Comment", message: "Chat message" };
const STATUSES = [
  { value: "", label: "Open" },
  { value: "actioned", label: "Settled" },
  { value: "dismissed", label: "Dismissed" },
];

export default function ReportsPanel() {
  const { communityId } = useHub();
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(null);

  const [version, setVersion] = useState(0);
  const load = () => setVersion((v) => v + 1);

  useEffect(() => {
    let live = true;
    communityHubApi
      .reports(communityId, { status })
      .then((data) => {
        if (!live) return;
        setRows(data.results);
        setError("");
      })
      .catch((e) => live && setError(hubErrorText(e)));
    return () => {
      live = false;
    };
  }, [communityId, status, version]);

  const remove = async ({ reason }) => {
    const { reportRow } = removing;
    const id = communityId;
    if (reportRow.targetType === "post") await communityHubApi.removePost(id, reportRow.targetId, reason);
    else if (reportRow.targetType === "comment") await communityHubApi.removeComment(id, reportRow.targetId, reason);
    else await communityHubApi.removeChat(id, reportRow.targetId, reason);
    toast({ title: "Removed", message: "The author was told and the report is settled." });
    setRemoving(null);
    load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Show reports">
        {STATUSES.map((s) => (
          <button key={s.value || "open"} type="button" aria-pressed={status === s.value} onClick={() => { setStatus(s.value); setRows(null); }} className={`h-8 rounded-full border px-3 text-[12.5px] font-semibold ${status === s.value ? "border-ink bg-ink text-white" : "border-[var(--line)] text-stone-600 hover:bg-stone-50"}`}>
            {s.label}
          </button>
        ))}
      </div>
      {error && <InlineError message={error} onRetry={load} />}
      {rows === null && !error ? (
        <Loading label="Loading reports" />
      ) : rows?.length === 0 ? (
        <EmptyState icon={Flag} title={status ? "Nothing here" : "No open reports"} message={status ? "No reports with that outcome." : "When a member reports a post, comment or message, it appears here."} />
      ) : (
        <ul className="space-y-3" aria-label="Reports">
          {rows?.map((r) => (
            <li key={r.id}>
              <Card className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="warning">{KIND[r.targetType] || r.targetType}</Badge>
                  <Badge tone={flagStatusTone(r.status)}>{flagStatusLabel(r.status)}</Badge>
                  <span className="text-[11.5px] text-stone-400">{ago(r.createdAt)}</span>
                </div>
                <p className="mt-2 text-[13px] text-stone-700">
                  {r.preview.exists ? (
                    <>
                      <strong className="text-ink">{r.preview.author}</strong>: “{r.preview.text}”
                    </>
                  ) : (
                    <em>This content no longer exists.</em>
                  )}
                </p>
                <p className="mt-1 text-[12.5px] text-stone-500">Reported because: {r.reason}</p>
                {r.preview.exists && !r.preview.removed && r.status !== "actioned" && r.status !== "dismissed" && (
                  <button type="button" onClick={() => setRemoving({ reportRow: r })} className="btn-secondary mt-3 !h-8 text-[12px]">Remove this {KIND[r.targetType]?.toLowerCase()}</button>
                )}
                {r.preview.removed && <p className="mt-2 text-[12px] text-stone-400">Already removed.</p>}
              </Card>
            </li>
          ))}
        </ul>
      )}
      {removing && (
        <ReasonDrawer
          title={`Remove this ${KIND[removing.reportRow.targetType]?.toLowerCase()}`}
          subtitle={removing.reportRow.preview.author}
          intro="The author is told why. The content is hidden for everyone and this report is settled."
          placeholder="Why is it being removed?"
          confirmLabel="Remove"
          onClose={() => setRemoving(null)}
          onSubmit={remove}
        />
      )}
    </div>
  );
}
