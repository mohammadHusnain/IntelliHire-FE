import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { notificationsApi } from "@/api/notificationsApi";
import { Notice, SettingList, SettingRow } from "@/components/app/primitives";

export default function LiveNotificationPreferences({ fields, sections }) {
  const [preferences, setPreferences] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const load = useCallback(async (signal) => {
    setLoading(true);
    setError("");
    try {
      setPreferences(await notificationsApi.getPreferences({ signal }));
    } catch (cause) {
      if (!signal?.aborted) setError(cause?.message || "Couldn't load notification preferences.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => !controller.signal.aborted && load(controller.signal));
    return () => controller.abort();
  }, [load]);

  const update = async (key, value) => {
    if (saving || !preferences) return;
    const previous = preferences;
    setPreferences({ ...previous, [key]: value });
    setSaving(true);
    setSaved(false);
    setError("");
    try {
      setPreferences({ ...previous, ...(await notificationsApi.updatePreferences({ [key]: value })) });
      setSaved(true);
    } catch (cause) {
      setPreferences(previous);
      setError(cause?.message || "Couldn't save this preference.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <p role="status" className="flex items-center gap-2 py-6 text-[14px] text-stone-500"><Loader2 size={16} aria-hidden className="animate-spin" /> Loading preferences…</p>;
  }

  if (error && !preferences) {
    return <Notice tone="danger" onRetry={() => void load()}>{error}</Notice>;
  }

  return (
    <div className="space-y-6">
      {error && <Notice tone="danger">{error}</Notice>}
      {saved && <p role="status" className="text-[13px] font-medium text-emerald-700">Saved</p>}
      {(sections || [{ fields }]).map((section, index) => (
        <SettingList key={section.label || index} label={section.label}>
          {section.fields.map((field) => (
            <SettingRow key={field.key} title={field.title} description={field.description} checked={Boolean(preferences?.[field.key])} onChange={(value) => void update(field.key, value)} disabled={saving} />
          ))}
        </SettingList>
      ))}
    </div>
  );
}
