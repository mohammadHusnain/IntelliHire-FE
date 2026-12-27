import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, Mic } from "lucide-react";
import { Choice, FactList, FormField, FormSection, Notice, PageHeader, SideLayout } from "@/components/app/primitives";
import SkillsInput from "@/components/jobs/SkillsInput";
import { mockInterviewApi as api } from "@/api/mockInterviewApi";
import { useRemote } from "@/hooks/useRemote";
import photo from "@/assets/photos/video-interview-640.webp";
import { FIELDS, FOCUS_SUGGESTIONS, LEVELS, NOTES_MAX, STYLES, levelLabel, styleLabel } from "./options";

export default function Setup() {
  const navigate = useNavigate();
  const [field, setField] = useState("Engineering");
  const [roleId, setRoleId] = useState("");
  const [customRole, setCustomRole] = useState("");
  const [focus, setFocus] = useState([]);
  const [level, setLevel] = useState("mid");
  const [style, setStyle] = useState("technical");
  const [notes, setNotes] = useState("");
  const [useCv, setUseCv] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState("");
  const roles = useRemote((o) => (field === "Other" ? Promise.resolve({ results: [] }) : api.roles({ category: field }, o)), [field]);
  const catalog = roles.data?.results || [];
  const picked = catalog.find((r) => r.id === roleId);
  const suggestions = useMemo(() => [...(picked?.focus_skills || []), ...FOCUS_SUGGESTIONS[field]], [picked, field]);
  const roleTitle = picked ? picked.title : customRole.trim();

  const chooseField = (value) => {
    setField(value);
    setRoleId("");
    setFocus([]);
  };

  const start = async () => {
    if (!roleTitle) return setError("Choose a role, or type the role you want to practise for.");
    setBusy(true);
    setError("");
    setOpenId("");
    try {
      const session = await api.create({
        details: { field, role: roleTitle, focus, experience_level: level, style, notes: notes.trim() },
        role_id: picked ? picked.id : null,
        use_cv: useCv,
      });
      navigate(`/candidate/interview/room?s=${session.id}`);
    } catch (e) {
      if (e.status === 429) setError("You have reached today's limit of 5 practice interviews. Try again tomorrow.");
      else if (e.code === "session_in_progress") {
        setOpenId(e.field?.("session_id") || "");
        setError("You already have a practice interview open. Resume it or end it first.");
      } else setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const summary = (
    <div className="wide-only overflow-hidden rounded-2xl border border-[var(--line)]">
      <img src={photo} width={640} height={476} alt="A candidate at a laptop, in a video interview" decoding="async" className="aspect-[16/10] w-full object-cover" />
      <div className="p-5">
        <p className="text-[16px] font-semibold leading-6 text-ink [overflow-wrap:anywhere]">{roleTitle || "Choose a role"}</p>
        <FactList className="mt-3" items={[["Style", styleLabel(style)], ["Level", levelLabel(level)], ["Focus", focus.join(", ")], ["Length", "3 minutes"], ["You need", "A microphone"]]} />
      </div>
    </div>
  );

  const bar = (
    <div className="space-y-3">
      {error && (
        <Notice tone="danger" action={openId && <Link to={`/candidate/interview/room?s=${openId}`} className="btn-secondary">Resume the open interview</Link>}>{error}</Notice>
      )}
      <button type="button" onClick={start} disabled={busy} className="btn-primary btn-lg w-full">
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Mic size={16} />} Continue to the interview
      </button>
    </div>
  );

  return (
    <div>
      <PageHeader title="New interview" subtitle="A 3-minute spoken interview with an AI interviewer, then a scored report. You need a microphone." />
      <SideLayout side={summary} bar={bar}>
        <FormSection title="Role">
          <FormField label="Field">
            <Choice label="Field" options={FIELDS} value={field} onChange={chooseField} />
          </FormField>
          <FormField label="Role" hint="Pick one, or type your own.">
            {roles.status === "loading" && !roles.data && <p role="status" className="mb-3 flex h-10 items-center gap-2 text-[14px] text-stone-500"><Loader2 size={16} aria-hidden className="animate-spin" /> Loading roles</p>}
            {field !== "Other" && catalog.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2">
                {catalog.map((r) => (
                  <button key={r.id} type="button" aria-pressed={roleId === r.id} onClick={() => { setRoleId(r.id === roleId ? "" : r.id); setCustomRole(""); setError(""); }}
                    className={`min-h-[var(--btn-h)] rounded-xl border px-3 text-left text-[14px] transition-colors ${roleId === r.id ? "border-ink bg-ink font-medium text-white" : "border-[#D6D3D1] text-stone-600 hover:border-[#A8A29E] hover:text-ink"}`}>
                    {r.title}
                  </button>
                ))}
              </div>
            )}
            {roles.status === "error" && <Notice tone="danger" className="mb-3" onRetry={roles.reload}>{roles.error.message}</Notice>}
            <input aria-label="Your own role" value={customRole} maxLength={100} onChange={(e) => { setCustomRole(e.target.value); setRoleId(""); setError(""); }}
              className="field" placeholder={field === "Business" ? "For example: Business Developer" : "For example: React Native Developer"} />
          </FormField>
        </FormSection>

        <FormSection title="Level and style">
          <FormField label="Your experience level">
            <Choice label="Experience level" options={LEVELS} value={level} onChange={setLevel} />
          </FormField>
          <FormField label="Interview style" hint={STYLES.find((s) => s.value === style)?.hint}>
            <Choice label="Interview style" options={STYLES} value={style} onChange={setStyle} />
          </FormField>
        </FormSection>

        <FormSection title="Extras" hint="All of this is optional.">
          <SkillsInput id="focus" label="Focus, stack or specialisation" hint="What the questions should cover." value={focus} onChange={setFocus} suggestions={suggestions} max={12} />
          <FormField label="Anything else?" htmlFor="notes" aside={`${notes.length}/${NOTES_MAX}`}>
            <textarea id="notes" rows={3} maxLength={NOTES_MAX} value={notes} onChange={(e) => setNotes(e.target.value)} className="field !h-auto py-3"
              placeholder="For example: a fintech company interview next week; I struggle with system design questions." />
          </FormField>
          <label className="flex min-h-[44px] items-start gap-3 text-[14px] leading-6 text-stone-700">
            <input type="checkbox" checked={useCv} onChange={(e) => setUseCv(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#0D0D0D]" />
            <span>Let the interviewer use my CV. Personal details are removed first. It needs a CV on your profile.</span>
          </label>
        </FormSection>
      </SideLayout>
    </div>
  );
}
