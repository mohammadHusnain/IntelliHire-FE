// The candidate's profile: who they are on the left, what to fill in on the right. The photo, the CV and the education and
// experience rows are saved at once; the rest is a draft until "Save changes".
import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { Choice, FormField, FormSection } from "@/components/app/primitives";
import AuthField from "@/components/shared/AuthField";
import SkillsInput from "@/components/jobs/SkillsInput";
import CvCard from "@/components/candidate/profile/CvCard";
import PersonPanel from "@/components/candidate/profile/PersonPanel";
import { EducationCard, ExperienceCard } from "@/components/candidate/ProfileRowsCard";
import RolePicker from "@/components/candidate/RolePicker";
import { USE_MOCK_API } from "@/config/env";
import { changedFields, mapFieldErrors, profileApi } from "@/api/profileApi";
import { useAuthStore } from "@/store/authStore";
import { useCandidateActions, useCandidateRecord } from "@/store/candidateStore";
import { profileCompletion } from "@/lib/candidateStats";
import { focusFirstError } from "@/lib/focusFirstError";
import { skillsForRole } from "@/lib/interview/questionBank";
import { toast } from "@/store/toastStore";

const BIO_MAX = 400;
const MAX_SKILLS = 20;
const EXPERIENCE = [{ value: "entry", label: "Entry" }, { value: "mid", label: "Mid" }, { value: "senior", label: "Senior" }];
const SECTION_FOR = { photo: "person", headline: "basics", targetRole: "role", skills: "role", bio: "about", links: "links", cv: "cv" };

const pickDraft = (p) => ({
  fullName: p.fullName,
  phone: p.phone || "",
  headline: p.headline,
  location: p.location,
  experience: USE_MOCK_API ? p.experience || "mid" : p.experience || "",
  bio: p.bio,
  targetRole: p.targetRole,
  skills: [...p.skills],
  links: { ...p.links },
});

const urlOk = (v, host) => !v || (/^https?:\/\/\S+\.\S+/.test(v) && (!host || v.includes(host)));

export default function CandidateProfile() {
  const { profile } = useCandidateRecord();
  const { updateProfile } = useCandidateActions();
  const user = useAuthStore((s) => s.user);
  const updateMe = useAuthStore((s) => s.updateMe);
  const [draft, setDraft] = useState(() => pickDraft(profile));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const base = useMemo(() => pickDraft(profile), [profile]);
  const dirty = JSON.stringify(base) !== JSON.stringify(draft);
  const completion = useMemo(() => profileCompletion({ ...profile, ...draft }), [profile, draft]);
  const suggestions = useMemo(
    () => (draft.targetRole ? skillsForRole(draft.targetRole).filter((s) => !draft.skills.includes(s)).slice(0, 10) : []),
    [draft.targetRole, draft.skills],
  );

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const set = (field, value) => {
    setDraft((d) => ({ ...d, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: "" }));
  };
  const setLink = (key, value) => {
    setDraft((d) => ({ ...d, links: { ...d.links, [key]: value } }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: "" }));
  };

  const save = async () => {
    const e = {};
    if (draft.fullName.trim().length < 2) e.fullName = "Enter your full name";
    if (draft.bio.length > BIO_MAX) e.bio = `Keep it under ${BIO_MAX} characters`;
    if (!urlOk(draft.links.linkedin, "linkedin.com")) e.linkedin = "Enter a full LinkedIn URL";
    if (!urlOk(draft.links.github, "github.com")) e.github = "Enter a full GitHub URL";
    if (!urlOk(draft.links.portfolio)) e.portfolio = "Enter a full URL, including https://";
    setErrors(e);
    if (Object.keys(e).length) {
      toast({ type: "error", title: "Check the highlighted fields", message: `${Object.keys(e).length} field${Object.keys(e).length > 1 ? "s need" : " needs"} attention before saving.` });
      focusFirstError();
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      if (USE_MOCK_API) {
        await new Promise((r) => setTimeout(r, 450));
        updateProfile({ ...draft, fullName: draft.fullName.trim(), headline: draft.headline.trim(), location: draft.location.trim() });
      } else {
        await saveToServer();
      }
      toast({ title: "Profile saved", message: completion.percent === 100 ? "Your profile is complete. Interviews will match it closely." : `${completion.percent}% complete. ${completion.items.filter((i) => !i.done).length} steps left.` });
    } catch (error) {
      const fields = mapFieldErrors(error.fieldErrors);
      if (Object.keys(fields).length) {
        setErrors((current) => ({ ...current, ...fields }));
        focusFirstError();
      }
      toast({ type: "error", title: "Profile not saved", message: error.message });
    } finally {
      setSaving(false);
    }
  };

  // Real backend: send only what changed. The name lives on the account, everything else on the profile.
  const saveToServer = async () => {
    const trimmed = { ...draft, fullName: draft.fullName.trim(), headline: draft.headline.trim(), location: draft.location.trim() };
    let account = user;
    if (trimmed.fullName !== base.fullName) {
      const me = await updateMe({ fullName: trimmed.fullName });
      if (!me.success) {
        const failure = new Error(me.error);
        failure.fieldErrors = { full_name: me.fieldErrors?.full_name || [me.error] };
        throw failure;
      }
      account = me.user;
    }
    const changes = changedFields(trimmed, base);
    const next = Object.keys(changes).length ? await profileApi.save(changes, account) : null;
    updateProfile(next ? { ...next, fullName: account.name } : { fullName: account.name });
  };

  const jump = (key) => document.getElementById(`section-${SECTION_FOR[key]}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="pb-24">
      <div className="person-layout">
        <div id="section-person" className="scroll-mt-24">
          <PersonPanel profile={profile} user={user} updateProfile={updateProfile} missing={completion.items.filter((i) => !i.done)} onJump={jump} />
        </div>

        <div className="min-w-0 space-y-6">
          <Part id="basics" title="Basics" hint="How you appear to recruiters and communities.">
            <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
              <AuthField label="Full name" value={draft.fullName} onChange={(e) => set("fullName", e.target.value)} error={errors.fullName} autoComplete="name" />
              <AuthField label="Email" value={profile.email} readOnly hint="Used to sign in. Contact support to change it." className="[&_input]:bg-stone-100 [&_input]:text-stone-600" />
              <AuthField label="Headline" value={draft.headline} onChange={(e) => set("headline", e.target.value)} error={errors.headline} placeholder="For example: Frontend Developer at Acme" maxLength={80} />
              {!USE_MOCK_API && <AuthField label="Phone" type="tel" value={draft.phone} onChange={(e) => set("phone", e.target.value)} error={errors.phone} placeholder="+92 300 1234567" autoComplete="tel" />}
              <AuthField label="Location" value={draft.location} onChange={(e) => set("location", e.target.value)} error={errors.location} placeholder="City, Country" autoComplete="address-level2" />
            </div>
            <FormField label="Experience level">
              <Choice label="Experience level" options={EXPERIENCE} value={draft.experience} onChange={(v) => set("experience", v)} />
            </FormField>
          </Part>

          <Part id="role" title="Target role and skills" hint="Interviews default to this role, and skills shape the questions.">
            <FormField label="Target role" htmlFor="target-role">
              <RolePicker id="target-role" value={draft.targetRole} onChange={(r) => set("targetRole", r)} />
            </FormField>
            <SkillsInput id="skills" label="Skills" value={draft.skills} max={MAX_SKILLS} suggestions={suggestions} error={errors.skills} onChange={(skills) => set("skills", skills.map((x) => x.replace(/\s+/g, " ")))} />
          </Part>

          <Part id="about" title="About" hint="A few lines on your experience and what you are looking for.">
            <FormField label="Short bio" htmlFor="bio" aside={`${draft.bio.length}/${BIO_MAX}`} error={errors.bio}>
              <textarea id="bio" value={draft.bio} onChange={(e) => set("bio", e.target.value.slice(0, BIO_MAX))} rows={5} aria-invalid={errors.bio ? "true" : undefined} className="field !h-auto resize-none py-3"
                placeholder="Frontend developer with three years building accessible React apps. Looking for a product-focused team where…" />
            </FormField>
          </Part>

          <CvCard id="section-cv" profile={profile} user={user} updateProfile={updateProfile} />

          <Part id="links" title="Links" hint="Help companies see your work.">
            <AuthField label="LinkedIn" type="url" value={draft.links.linkedin} onChange={(e) => setLink("linkedin", e.target.value)} error={errors.linkedin} placeholder="https://linkedin.com/in/your-profile" />
            <AuthField label="GitHub" type="url" value={draft.links.github} onChange={(e) => setLink("github", e.target.value)} error={errors.github} placeholder="https://github.com/your-username" />
            <AuthField label="Portfolio" type="url" value={draft.links.portfolio} onChange={(e) => setLink("portfolio", e.target.value)} error={errors.portfolio} placeholder="https://yourportfolio.com" />
          </Part>

          {!USE_MOCK_API && (
            <>
              <EducationCard rows={profile.education || []} onRowsChange={(education) => updateProfile({ education })} />
              <ExperienceCard rows={profile.experienceRows || []} onRowsChange={(experienceRows) => updateProfile({ experienceRows })} />
            </>
          )}
        </div>
      </div>

      {/* Stays in view while something is not saved. */}
      <div className={`fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line)] bg-white transition-[transform,opacity] duration-150 lg:left-[240px] ${dirty ? "" : "pointer-events-none translate-y-full opacity-0"}`} aria-hidden={!dirty}>
        <div className="mx-auto flex max-w-[var(--content)] flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 sm:px-6 lg:px-8">
          <p className="w-full text-[14px] text-stone-600 sm:w-auto sm:flex-1">You have unsaved changes</p>
          <button type="button" onClick={() => { setDraft(base); setErrors({}); }} tabIndex={dirty ? 0 : -1} className="btn-secondary flex-1 sm:flex-none">Discard</button>
          <button type="button" onClick={save} disabled={saving} tabIndex={dirty ? 0 : -1} className="btn-primary flex-1 sm:flex-none">
            {saving ? <><Loader2 size={16} className="animate-spin" /> Saving…</> : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

const Part = ({ id, ...section }) => <div id={`section-${id}`} className="scroll-mt-24"><FormSection {...section} /></div>;
