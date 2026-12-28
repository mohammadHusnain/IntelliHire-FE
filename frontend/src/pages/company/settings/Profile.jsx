import { useMemo, useRef, useState } from "react";
import { Building2, Loader2 } from "lucide-react";
import { FormField } from "@/components/app/primitives";
import { Panel } from "@/components/app/SettingsLayout";
import ProfileField from "@/components/company/ProfileField";
import { companyApi, mapCompanyFieldErrors } from "@/api/companyApi";
import { USE_MOCK_API } from "@/config/env";
import { LOGO_MAX_BYTES, LOGO_TYPES, changedCompanyFields } from "@/lib/companyMap";
import { isWebsite } from "@/lib/companyProfileForm";
import { useAuthStore } from "@/store/authStore";
import { useCompanyActions, useCompanyRecord } from "@/store/companyStore";
import { toast } from "@/store/toastStore";

/** What candidates see on the roles. Only a company admin may edit it (the server enforces it as well). */
export default function Profile({ canEdit, draft, setDraft, saved, onSaved }) {
  const record = useCompanyRecord();
  const { updateProfile, hydrateProfile } = useCompanyActions();
  const account = useAuthStore((s) => s.user);
  const updateMe = useAuthStore((s) => s.updateMe);
  const logoInput = useRef(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const dirty = useMemo(() => JSON.stringify(record.profile) !== JSON.stringify(draft), [record.profile, draft]);

  const set = (key, value) => {
    setDraft((d) => ({ ...d, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: "" }));
  };

  // The name belongs to the person's own account, everything else to the company. The header and the sidebar follow at once.
  const saveName = async () => {
    const fullName = draft.ownerName.trim();
    if (fullName === record.profile.ownerName) return account;
    const me = await updateMe({ fullName });
    if (!me.success) throw Object.assign(new Error(me.error), { fieldErrors: { full_name: me.fieldErrors?.full_name || [me.error] } });
    hydrateProfile(me.user, { ownerName: me.user.name });
    return me.user;
  };

  const save = async () => {
    const found = {};
    if (draft.companyName.trim().length < 2) found.companyName = "Company name is required";
    if (!USE_MOCK_API && !draft.ownerName?.trim()) found.ownerName = "Your name is required";
    if (draft.website && !isWebsite(draft.website)) found.website = "Enter a full URL, including https://";
    setErrors(found);
    if (Object.keys(found).length || saving) return;
    setSaving(true);
    try {
      if (USE_MOCK_API) {
        await new Promise((r) => setTimeout(r, 400));
        updateProfile(draft);
      } else {
        const me = await saveName();
        const changes = changedCompanyFields(draft, record.profile);
        const profile = Object.keys(changes).length ? await companyApi.saveProfile(changes, me) : { ownerName: me.name };
        hydrateProfile(me, profile);
        setDraft((d) => ({ ...d, ...profile }));
      }
      onSaved();
      toast({ title: "Company profile saved", message: "Candidates see this on your roles." });
    } catch (error) {
      const fields = mapCompanyFieldErrors(error.fieldErrors);
      if (Object.keys(fields).length) setErrors((current) => ({ ...current, ...fields }));
      toast({ type: "error", title: "Profile not saved", message: error.message });
    } finally {
      setSaving(false);
    }
  };

  const storeLogo = async (action, done, failed) => {
    setLogoBusy(true);
    try {
      const profile = await action();
      hydrateProfile(account, profile);
      // The server counts the logo in how complete the profile is: keep both, or the form would look unsaved.
      setDraft((d) => ({ ...d, logo: profile.logo, completion: profile.completion }));
      toast(done);
    } catch (error) {
      toast({ type: "error", title: failed, message: error.fieldErrors?.logo?.[0] || error.message });
    } finally {
      setLogoBusy(false);
    }
  };
  const changeLogo = (file) => {
    if (!file) return undefined;
    if (!LOGO_TYPES.test(file.name)) return toast({ type: "error", title: "Unsupported file", message: "Choose a JPG or PNG image." });
    if (file.size > LOGO_MAX_BYTES) return toast({ type: "error", title: "Image too large", message: "Choose an image under 2 MB." });
    return storeLogo(() => companyApi.setLogo(file, account), { title: "Logo updated", message: "Candidates see it on your roles." }, "Couldn't update the logo");
  };
  const removeLogo = () => storeLogo(() => companyApi.removeLogo(account), { type: "info", title: "Logo removed" }, "Couldn't remove the logo");

  const field = (name) => <ProfileField name={name} form={draft} errors={errors} onChange={set} disabled={!canEdit} />;
  return (
    <div>
      <Panel title="Company profile" hint="What candidates see on your roles." saved={saved}>
        {!canEdit && <p role="status" className="mb-6 text-[14px] leading-6 text-stone-600">Only a company admin can change the company profile.</p>}
        {!USE_MOCK_API && (
          <div className="mb-6 flex items-center gap-4">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--line)] bg-stone-50 text-stone-500">
              {draft.logo ? <img src={draft.logo} alt="Company logo" width={64} height={64} className="h-full w-full object-cover" /> : <Building2 size={24} aria-hidden />}
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-medium leading-5 text-ink">Logo</p>
              <p className="text-[13px] leading-5 text-stone-500">JPG or PNG, up to 2 MB.</p>
            </div>
            {canEdit && (
              <div className="ml-auto flex flex-wrap justify-end gap-1">
                <input ref={logoInput} type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" aria-label="Logo file" hidden onChange={(e) => { changeLogo(e.target.files?.[0]); e.target.value = ""; }} />
                {draft.logo && <button type="button" onClick={removeLogo} disabled={logoBusy} className="btn-ghost">Remove</button>}
                <button type="button" onClick={() => logoInput.current?.click()} disabled={logoBusy} className="btn-secondary">{logoBusy && <Loader2 size={16} className="animate-spin" />} {draft.logo ? "Replace" : "Upload"}</button>
              </div>
            )}
          </div>
        )}
        <div className="grid gap-6 sm:grid-cols-2">
          {field("companyName")}
          <FormField label={USE_MOCK_API ? "Owner" : "Your name"} htmlFor="owner" error={errors.ownerName} aside={USE_MOCK_API ? undefined : "Shown in the header"}>
            <input id="owner" value={draft.ownerName || ""} maxLength={150} autoComplete="name" onChange={(e) => set("ownerName", e.target.value)} disabled={!canEdit} aria-invalid={errors.ownerName ? "true" : undefined} className="field" />
          </FormField>
          {field("industry")}
          {field("companySize")}
          {field("website")}
          {field("location")}
          {!USE_MOCK_API && field("phone")}
          <div className="sm:col-span-2">{field("description")}</div>
        </div>
      </Panel>
      {canEdit && (
        <div className="save-bar">
          <button type="button" onClick={save} disabled={!dirty || saving} className="btn-primary">{saving ? <><Loader2 size={16} className="animate-spin" /> Saving…</> : "Save changes"}</button>
          <button type="button" onClick={() => { setDraft({ ...record.profile }); setErrors({}); }} disabled={!dirty} className="btn-secondary">Discard</button>
          {dirty && <p className="save-state text-stone-500">Not saved yet</p>}
        </div>
      )}
    </div>
  );
}
