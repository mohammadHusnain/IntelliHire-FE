import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Circle, Loader2 } from "lucide-react";
import { Avatar } from "@/components/app/HeaderMenus";
import { profileApi } from "@/api/profileApi";
import { mockInterviewApi } from "@/api/mockInterviewApi";
import { USE_MOCK_API } from "@/config/env";
import { useRemote } from "@/hooks/useRemote";
import { formatDate, sessionStats } from "@/lib/candidateStats";
import { squareDataUrl, squareJpeg } from "@/lib/imageFile";
import { useCandidateRecord } from "@/store/candidateStore";
import { toast } from "@/store/toastStore";

// The practice numbers come from the server (practice history, Module 11); the demo build keeps its local ones.
function usePracticeStats() {
  const { sessions, prefs } = useCandidateRecord();
  const progress = useRemote((o) => (USE_MOCK_API ? Promise.resolve(null) : mockInterviewApi.progress(o)), []);
  if (USE_MOCK_API) return sessionStats(sessions, prefs.weeklyGoal);
  const scores = (progress.data?.scores_over_time || []).map((x) => x.score);
  return {
    count: progress.data?.scored_sessions || 0,
    avg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
    best: progress.data?.best_score ? Math.round(progress.data.best_score) : 0,
  };
}

/** Who the profile is about: the photo, the name, and what is still missing. `onJump(key)` goes to the part of the form. */
export default function PersonPanel({ profile, user, updateProfile, missing, onJump }) {
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const stats = usePracticeStats();

  const onPhoto = async (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast({ type: "error", title: "Unsupported file", message: "Choose a JPG, PNG or WebP image." });
    if (file.size > 8 * 1024 * 1024) return toast({ type: "error", title: "Image too large", message: "Choose an image under 8 MB." });
    setBusy(true);
    try {
      if (USE_MOCK_API) updateProfile({ photo: await squareDataUrl(file) });
      else updateProfile({ photo: (await profileApi.setAvatar(await squareJpeg(file), user)).photo });
      toast({ title: "Photo updated", message: "Your new photo is live across IntelliHire." });
    } catch (error) {
      const serverMessage = error?.fieldErrors?.avatar?.[0] || error?.message;
      toast({ type: "error", title: "Couldn't update the photo", message: error?.status ? serverMessage : "Try a different file." });
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = async () => {
    try {
      if (USE_MOCK_API) updateProfile({ photo: null });
      else updateProfile({ photo: (await profileApi.removeAvatar(user)).photo });
      toast({ type: "info", title: "Photo removed" });
    } catch (error) {
      toast({ type: "error", title: "Couldn't remove the photo", message: error.message });
    }
  };

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
        <Avatar name={profile.fullName} photo={profile.photo} size={96} />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => fileRef.current?.click()} className="btn-secondary">
            {busy && <Loader2 size={16} className="animate-spin" />} {profile.photo ? "Change photo" : "Add photo"}
          </button>
          {profile.photo && <button type="button" onClick={removePhoto} className="btn-ghost">Remove photo</button>}
        </div>
        <input ref={fileRef} type="file" accept="image/*" aria-label="Profile photo" className="hidden" onChange={(e) => { onPhoto(e.target.files[0]); e.target.value = ""; }} />
      </div>

      <div>
        <h1 className="text-[28px] font-semibold leading-9 tracking-[-0.015em] text-ink [overflow-wrap:anywhere]">{profile.fullName}</h1>
        <p className="mt-1 text-[14px] leading-6 text-stone-600">{profile.headline || "Add a headline so recruiters know what you do"}</p>
        <p className="mt-2 text-[13px] leading-5 text-stone-500">{profile.location ? `${profile.location}. ` : ""}Member since {formatDate(profile.joinedAt, { month: "long", year: "numeric" })}</p>
        {stats.count > 0 && (
          <Link to="/candidate/reports" className="quiet-link mt-3 inline-block">
            {stats.count} scored interview{stats.count === 1 ? "" : "s"}, average {stats.avg || "–"}, best {stats.best || "–"}
          </Link>
        )}
      </div>

      {missing.length > 0 && (
        <section aria-labelledby="missing-title">
          <h2 id="missing-title" className="text-[14px] font-semibold leading-6 text-ink">{missing.length === 1 ? "1 thing is missing" : `${missing.length} things are missing`}</h2>
          <ul className="mt-2 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-white">
            {missing.map((it) => (
              <li key={it.key} className="first:[&>button]:rounded-t-2xl last:[&>button]:rounded-b-2xl">
                <button type="button" onClick={() => onJump(it.key)} className="row-hover flex min-h-[44px] w-full items-center gap-3 px-4 text-left text-[14px] text-ink">
                  <Circle size={16} aria-hidden className="shrink-0 text-stone-400" />
                  <span className="min-w-0 flex-1">{it.label}</span>
                  <ChevronRight size={16} aria-hidden className="shrink-0 text-stone-400" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
