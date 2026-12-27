import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Card, EmptyState, FactList, PageHeader, StageStrip } from "@/components/app/primitives";
import ProfileField from "@/components/company/ProfileField";
import TeamPhoto from "@/components/company/TeamPhoto";
import { companyApi, mapCompanyFieldErrors } from "@/api/companyApi";
import { USE_MOCK_API } from "@/config/env";
import { ROUTES } from "@/config/routes";
import { changedCompanyFields, isCompanyAdmin } from "@/lib/companyMap";
import { SIZES, isWebsite } from "@/lib/companyProfileForm";
import { useAuthStore } from "@/store/authStore";
import { useCompanyActions, useCompanyRecord } from "@/store/companyStore";
import { toast } from "@/store/toastStore";

const STEPS = ["Company", "Details", "Ready"];

/** `embedded`: shown inside the "waiting for approval" page, where saving stays on the page (no roles can be posted yet). */
export default function CompanyOnboarding({ embedded = false }) {
  const navigate = useNavigate();
  const record = useCompanyRecord();
  const { updateProfile, hydrateProfile } = useCompanyActions();
  const account = useAuthStore((s) => s.user);
  const canEdit = USE_MOCK_API || isCompanyAdmin(account);
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(() => ({ ...record.profile }));
  const [errors, setErrors] = useState({});

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: "" }));
  };

  const next = () => {
    const e = {};
    if (step === 1) {
      if (form.companyName.trim().length < 2) e.companyName = "Enter your company name";
      if (!form.industry) e.industry = "Choose an industry";
    }
    if (step === 2 && form.website && !isWebsite(form.website)) e.website = "Enter a full URL, including https://";
    setErrors(e);
    if (Object.keys(e).length) return;
    setStep((s) => s + 1);
  };

  const finish = async () => {
    if (saving) return;
    setSaving(true);
    if (!USE_MOCK_API) {
      try {
        const changes = changedCompanyFields(form, record.profile);
        if (Object.keys(changes).length) hydrateProfile(account, await companyApi.saveProfile(changes, account));
        if (embedded) {
          toast({ title: "Company profile saved", message: "The reviewer sees the updated profile." });
          setStep(1);
        } else {
          toast({ title: "Company profile saved", message: "Post your first role whenever you are ready." });
          navigate(ROUTES.COMPANY.JOB_CREATE);
        }
      } catch (error) {
        // Show the server's message on the field it belongs to, on the step that holds it.
        const fields = mapCompanyFieldErrors(error.fieldErrors);
        if (Object.keys(fields).length) {
          setErrors(fields);
          setStep(["companyName", "industry", "companySize"].some((k) => fields[k]) ? 1 : 2);
        }
        toast({ type: "error", title: "Profile not saved", message: error.message });
      } finally {
        setSaving(false);
      }
      return;
    }
    await new Promise((r) => setTimeout(r, 400));
    updateProfile(form);
    setSaving(false);
    toast({ title: "Company profile saved", message: "Post your first role whenever you are ready." });
    navigate(ROUTES.COMPANY.JOB_CREATE);
  };

  if (!canEdit) {
    return (
      <div>
        <PageHeader title="Company profile" subtitle="Only a company admin can set up or change the company profile." />
        <EmptyState title="Ask your company admin" message="They can complete the profile in Settings." action={<button type="button" onClick={() => navigate(ROUTES.COMPANY.DASHBOARD)} className="btn-primary">Back to the dashboard</button>} />
      </div>
    );
  }

  const field = (name, aside) => <ProfileField name={name} form={form} errors={errors} onChange={set} aside={aside} />;
  const main = embedded ? "btn-dark" : "btn-primary"; // the waiting page has a main button of its own
  const wizard = (
    <Card className="p-5 sm:p-6">
      <StageStrip label="Steps" stages={STEPS.map((label, i) => ({ key: label, label, state: i + 1 < step ? "done" : i + 1 === step ? "current" : "waiting" }))} />
      <div className="mt-6 space-y-6 border-t border-[var(--line)] pt-6">
        {step === 1 && <>{field("companyName")}{field("industry")}{field("companySize", "Optional")}</>}
        {step === 2 && <>{field("website", "Optional")}{field("location", "Optional")}{field("description")}</>}
        {step === 3 && (
          <>
            <div>
              <h2 className="text-[20px] font-semibold leading-7 text-ink [overflow-wrap:anywhere]">{form.companyName} is set up</h2>
              <p className="mt-2 max-w-[60ch] text-[14px] leading-6 text-stone-600">
                {embedded ? "Save it, and the reviewer sees the updated profile." : "Next, post a role. IntelliHire makes its application link, scores every CV against your requirements and runs the first interview rounds."}
              </p>
            </div>
            <FactList items={[["Industry", form.industry], ["Team size", SIZES.find((x) => x.value === form.companySize)?.label || "Not set"], ["Website", form.website || "Not set"]]} />
          </>
        )}
      </div>
      <div className="mt-6 flex gap-2">
        {step < 3 ? <button type="button" onClick={next} className={main}>Continue</button> : (
          <button type="button" onClick={finish} disabled={saving} className={main}>{saving ? <><Loader2 size={16} className="animate-spin" /> Saving…</> : embedded ? "Save company profile" : "Post your first role"}</button>
        )}
        {step > 1 && <button type="button" onClick={() => setStep((s) => s - 1)} className="btn-secondary">Back</button>}
      </div>
    </Card>
  );

  if (embedded) return wizard;
  return (
    <div>
      <PageHeader title="Tell us about your company" subtitle="Candidates see this on every role you post. You can change it later in Settings." />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        {wizard}
        <TeamPhoto className="hidden w-full rounded-2xl lg:block lg:aspect-[3/4]" />
      </div>
    </div>
  );
}
