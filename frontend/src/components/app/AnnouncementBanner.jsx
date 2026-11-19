import { Info, AlertTriangle, CheckCircle2 } from "lucide-react";
import { usePlatformStore } from "@/store/platformStore";
import { announcementApi } from "@/api/platformAdminApi";
import { useRemote } from "@/hooks/useRemote";
import { USE_MOCK_API } from "@/config/env";

const TONES = {
  info: { icon: Info, cls: "bg-ink text-white" },
  warning: { icon: AlertTriangle, cls: "bg-amber-500 text-white" },
  success: { icon: CheckCircle2, cls: "bg-emerald-600 text-white" },
};

/** Platform-wide announcement set by admins in Settings. audience: "candidate" | "company". The real build reads it
 * from the server (GET /public/announcement/); the demo build from its local platform settings. */
export default function AnnouncementBanner({ audience, forcePreview }) {
  const local = usePlatformStore((s) => s.settings.announcement);
  const remote = useRemote((o) => (USE_MOCK_API || forcePreview ? Promise.resolve(null) : announcementApi.current(audience, o)), [audience, Boolean(forcePreview)]);
  const live = USE_MOCK_API ? local : remote.data ? { ...remote.data, enabled: true } : null;
  const a = forcePreview || live;
  if (!a?.enabled || !a.text?.trim() || (a.audience !== "all" && a.audience !== audience)) return null;
  const tone = TONES[a.tone] || TONES.info;
  const Icon = tone.icon;
  return (
    <div role="status" className={`flex items-center justify-center gap-2 px-4 py-2 text-center text-[13px] font-medium ${tone.cls}`}>
      <Icon size={15} className="shrink-0" /> <span>{a.text}</span>
    </div>
  );
}
