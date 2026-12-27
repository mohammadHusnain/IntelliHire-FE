import { useState } from "react";
import { Loader2 } from "lucide-react";
import AnnouncementBanner from "@/components/app/AnnouncementBanner";
import { Panel } from "@/components/app/SettingsLayout";
import { FormField, PageState, Select } from "@/components/app/primitives";
import { InlineError } from "@/components/admin/platformParts";
import { platformAdminApi } from "@/api/platformAdminApi";
import { useRemote } from "@/hooks/useRemote";
import { toast } from "@/store/toastStore";

const TONES = [["info", "Information"], ["warning", "Warning"], ["success", "Good news"]].map(([value, label]) => ({ value, label }));
const AUDIENCES = [["all", "Everyone"], ["candidate", "Candidates"], ["company", "Company staff"]].map(([value, label]) => ({ value, label }));
const ANNOUNCEMENT_MAX = 300;

/** The line at the top of every page, for everyone or for one side. */
export default function Announcement() {
  const remote = useRemote((o) => platformAdminApi.announcement(o), []);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const values = draft ?? remote.data;

  if (!values) return remote.status === "error" ? <PageState kind="error" message={remote.error.message} onRetry={remote.reload} /> : <PageState title="Loading the announcement" />;
  const on = Boolean(remote.data?.enabled);
  const set = (key, value) => { setDraft({ ...values, [key]: value }); setError(""); };

  const save = async (enabled) => {
    if (enabled && !values.text.trim()) return setError("Write the announcement before turning it on.");
    setBusy(true);
    try {
      const saved = await platformAdminApi.updateAnnouncement({ enabled, text: values.text.trim(), tone: values.tone, audience: values.audience });
      setDraft(null);
      remote.reload();
      toast({ title: enabled ? "Announcement is live" : "Announcement turned off", message: enabled ? "It shows at the top of every page for its audience." : undefined });
      return saved;
    } catch (cause) {
      setError(cause.field?.("text") || cause.message);
    } finally {
      setBusy(false);
    }
    return null;
  };

  return (
    <Panel title="Announcement" hint={on ? "On. It shows at the top of every page now." : "Off. Nobody sees it."}>
      <div className="space-y-5">
        <FormField label="Message" htmlFor="announcement-text" aside={`${values.text.length}/${ANNOUNCEMENT_MAX}`}>
          <textarea id="announcement-text" rows={3} maxLength={ANNOUNCEMENT_MAX} value={values.text} onChange={(e) => set("text", e.target.value)} className="field !h-auto py-2.5" placeholder="For example: Scheduled maintenance on Saturday from 10 pm to midnight." />
        </FormField>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="Tone"><Select label="Tone" value={values.tone} onChange={(v) => set("tone", v)} options={TONES} /></FormField>
          <FormField label="Shown to"><Select label="Shown to" value={values.audience} onChange={(v) => set("audience", v)} options={AUDIENCES} /></FormField>
        </div>
        {values.text.trim() && (
          <FormField label="Preview">
            <div className="overflow-hidden rounded-xl border border-[var(--line)]">
              <AnnouncementBanner audience={values.audience === "all" ? "candidate" : values.audience} forcePreview={{ ...values, enabled: true }} />
            </div>
          </FormField>
        )}
        {error && <InlineError message={error} />}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => save(true)} disabled={busy} className="btn-primary">{busy && <Loader2 size={16} className="animate-spin" />} {on ? "Save and keep on" : "Turn on"}</button>
          {on && <button type="button" onClick={() => save(false)} disabled={busy} className="btn-secondary">Turn off</button>}
        </div>
      </div>
    </Panel>
  );
}
