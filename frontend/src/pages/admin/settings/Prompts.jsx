import { useState } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
import { Panel } from "@/components/app/SettingsLayout";
import { Badge, Drawer, EmptyState, FormField, PageState } from "@/components/app/primitives";
import { InlineError, Loading } from "@/components/admin/platformParts";
import { platformAdminApi } from "@/api/platformAdminApi";
import { useRemote } from "@/hooks/useRemote";
import { eventTypeLabel } from "@/lib/platformMap";
import { formatDate } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";

/** Every prompt the platform uses. One opens its versions. */
export default function Prompts() {
  const [version, setVersion] = useState(0);
  const [openKey, setOpenKey] = useState("");
  const list = useRemote((o) => platformAdminApi.prompts(o), [version]);
  const rows = list.data?.results || list.data || [];

  if (!list.data) return list.status === "error" ? <PageState kind="error" message={list.error.message} onRetry={list.reload} /> : <PageState title="Loading the prompts" />;

  return (
    <>
      {rows.length === 0 ? (
        <EmptyState title="No prompts seeded" message="Modules seed their own prompt templates when they are first used." />
      ) : (
        <Panel title="Prompts" hint="What the models are told. Open one to read it, change it or go back to an earlier version.">
          <ul className="-my-3 divide-y divide-[var(--line)]">
            {rows.map((prompt) => (
              <li key={prompt.key}>
                <button type="button" onClick={() => setOpenKey(prompt.key)} aria-label={`${eventTypeLabel(prompt.key)}, versions`} className="-mx-3 flex min-h-[56px] w-[calc(100%+24px)] items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-stone-50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium leading-5 text-ink">{eventTypeLabel(prompt.key)}</span>
                    <span className="block truncate text-[13px] leading-5 text-stone-500">{prompt.key}{prompt.model_role && `, ${prompt.model_role} model`}</span>
                  </span>
                  <span className="shrink-0 text-[13px] tabular-nums text-stone-500">v{prompt.version ?? prompt.active_version ?? "?"}</span>
                  <ChevronRight size={16} aria-hidden className="shrink-0 text-stone-400" />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {list.status === "error" && <InlineError message={list.error.message} onRetry={list.reload} />}
      {openKey && <PromptVersions promptKey={openKey} onClose={() => setOpenKey("")} onChanged={() => setVersion((v) => v + 1)} />}
    </>
  );
}

/**
 * Every version of one prompt. A new version becomes active and must pass schema validation and
 * keep every placeholder the previous one had; rollback re-activates an earlier version.
 */
function PromptVersions({ promptKey, onClose, onChanged }) {
  const [version, setVersion] = useState(0);
  const remote = useRemote((o) => platformAdminApi.promptVersions(promptKey, o), [promptKey, version]);
  const [draft, setDraft] = useState(null); // the new version being written
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const rows = remote.data?.results || remote.data || [];
  const active = rows.find((row) => row.is_active) || rows[0];

  const send = async (name, call, said, explain) => {
    setBusy(name);
    setError("");
    try {
      await call();
      toast(said);
      setDraft(null);
      setVersion((v) => v + 1);
      onChanged();
    } catch (problem) {
      setError(explain(problem));
    } finally {
      setBusy("");
    }
  };
  const save = () => send("save", () => platformAdminApi.savePrompt(promptKey, draft), { title: "New version active", message: "The previous one stays available for rollback." }, (p) => p.field?.("system_text") || p.field?.("user_text") || p.field?.("output_schema") || p.message);
  const rollback = (row) => send(`roll-${row.version}`, () => platformAdminApi.rollbackPrompt(promptKey, row.version), { title: `Rolled back to v${row.version}`, message: "That version is active again." }, (p) => p.message);
  const write = (key) => (e) => { setDraft({ ...draft, [key]: e.target.value }); setError(""); };

  const footer = rows.length > 0 && (draft ? (
    <div className="flex gap-2">
      <button type="button" onClick={save} disabled={busy === "save"} className="btn-primary flex-1">{busy === "save" && <Loader2 size={16} className="animate-spin" />} Save as new version</button>
      <button type="button" onClick={() => { setDraft(null); setError(""); }} className="btn-secondary">Cancel</button>
    </div>
  ) : <button type="button" onClick={() => { setDraft({ system_text: active?.system_text || "", user_text: active?.user_text || "" }); setError(""); }} className="btn-primary w-full">Edit and save a new version</button>);

  return (
    <Drawer title={eventTypeLabel(promptKey)} subtitle={promptKey} onClose={onClose} footer={footer}>
      {remote.status === "error" ? <InlineError message={remote.error.message} onRetry={remote.reload} /> : rows.length === 0 ? (remote.data ? <p className="text-[14px] text-stone-500">No versions yet.</p> : <Loading label="Loading versions" />) : (
        <div className="space-y-5">
          {error && <InlineError message={error} />}
          {draft ? (
            <>
              <p className="text-[14px] leading-6 text-stone-600">A new version must keep every placeholder the current one uses. If it scores worse, roll back.</p>
              <FormField label="System text" htmlFor="prompt-system"><textarea id="prompt-system" value={draft.system_text} rows={8} onChange={write("system_text")} className="field !h-auto py-2.5 !text-[13px]" /></FormField>
              <FormField label="User text" htmlFor="prompt-user"><textarea id="prompt-user" value={draft.user_text} rows={12} onChange={write("user_text")} className="field !h-auto py-2.5 !text-[13px]" /></FormField>
            </>
          ) : (
            <ul className="divide-y divide-[var(--line)]">
              {rows.map((row) => (
                <li key={row.version} className="py-4 first:pt-0">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 text-[14px] font-medium leading-5 text-ink">Version {row.version} {row.is_active && <Badge tone="success">Active</Badge>}</p>
                      <p className="mt-0.5 text-[13px] leading-5 text-stone-500">{row.created_by || "System"}, {formatDate(row.created_at)}{row.model_role && `, ${row.model_role} model`}</p>
                    </div>
                    {!row.is_active && <button type="button" disabled={busy === `roll-${row.version}`} onClick={() => rollback(row)} className="btn-secondary shrink-0">Roll back to this</button>}
                  </div>
                  <details className="mt-2">
                    <summary className="quiet-link w-fit cursor-pointer list-none">Show the prompt</summary>
                    <p className="mt-2 max-h-[420px] overflow-y-auto whitespace-pre-wrap rounded-xl bg-stone-100 p-3 text-[13px] leading-5 text-stone-700 [overflow-wrap:anywhere]">{[row.system_text, row.user_text].filter(Boolean).join("\n\n")}</p>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Drawer>
  );
}
