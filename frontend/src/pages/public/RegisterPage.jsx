// Multi-step registration wizard
// Candidate: Account → Role & Skills → Links & CV → Review
// Company:   Account → Company Info
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ChevronDown, ImagePlus } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { USE_MOCK_API } from "@/config/env";
import { ROLE_CATEGORIES } from "@/data/rolesData";
import AccountType from "@/components/auth/AccountType";
import AuthNotice from "@/components/auth/AuthNotice";
import CvDrop from "@/components/auth/CvDrop";
import FieldError from "@/components/auth/FieldError";
import PasswordRules from "@/components/auth/PasswordRules";
import BrandPreview from "@/components/company/BrandPreview";
import ReviewList from "@/components/auth/ReviewList";
import RolePicker from "@/components/auth/RolePicker";
import SkillPicker from "@/components/auth/SkillPicker";
import StepBar from "@/components/auth/StepBar";
import AuthLayout from "@/components/layout/AuthLayout";
import AuthField from "@/components/shared/AuthField";
import ColorField from "@/components/shared/ColorField";
import LiquidWait from "@/components/shared/LiquidWait";
import { DEFAULT_COLORS } from "@/lib/brandTheme";
import { LOGO_ACCEPT, LOGO_HINT, prepareLogo } from "@/lib/logoFile";

const CANDIDATE_STEPS = ["Account", "Role & skills", "Links & CV", "Review"];
const COMPANY_STEPS = ["Account", "Company info"];
const FIRST_STEPS = ["Account", "Your details"]; // before we know which of the two it will be
const INDUSTRIES = [
  "Technology", "Finance", "Healthcare", "Education", "Retail", "Manufacturing",
  "Consulting", "Media", "Real Estate", "Non-profit", "Other",
];
const COMPANY_SIZES = ["1–10", "11–50", "51–200", "201–500", "500+"];
const MAX_SKILLS = 15;
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CV_EXTENSION_RX = /\.(pdf|docx)$/i;

// Backend field name -> form field name, and the wizard step each form field lives on.
const SERVER_FIELD = {
  full_name: "fullName", email: "email", password: "password", confirm_password: "confirmPassword",
  target_role: "desiredRole", skills: "skills", linkedin_url: "linkedIn", github_url: "github", resume: "cv",
  company_name: "companyName", industry: "industry", official_email: "email", admin_full_name: "fullName", admin_phone: "phone",
  logo: "logo", primary_color: "primaryColor", secondary_color: "secondaryColor",
};
const STEP_OF = { fullName: 1, email: 1, password: 1, confirmPassword: 1, desiredRole: 2, skills: 2, linkedIn: 3, github: 3, cv: 3, companyName: 2, industry: 2, phone: 2, logo: 2, primaryColor: 2, secondaryColor: 2 };

/** {backend_field: [msg]} -> { formField: firstMessage } */
function mapServerErrors(fieldErrors = {}) {
  const mapped = {};
  for (const [field, messages] of Object.entries(fieldErrors)) {
    const key = SERVER_FIELD[field];
    if (key && !mapped[key]) mapped[key] = messages[0];
  }
  return mapped;
}

const PANEL = {
  company: {
    headline: "Hire with evidence, not guesswork",
    points: ["AI reads every CV against your role", "Automated screening and technical rounds", "Structured reports for the final call"],
  },
  individual: {
    headline: "Rehearse the interview before it counts",
    points: ["Mock interviews for your exact role", "Feedback on delivery and technical depth", "Join focused talent communities"],
  },
  none: {
    headline: "Interviews that find real talent",
    points: ["Practise interviews as a candidate", "Run AI-assisted hiring as a company", "People always make the final decision"],
  },
};

const STEP_TITLES = {
  "individual-1": ["Create your account", "Choose how you will use IntelliHire."],
  "individual-2": ["Your role and skills", "We tailor interview questions to this."],
  "individual-3": ["Professional profile", "Connect your profiles and upload your CV."],
  "individual-4": ["Review and confirm", "Check everything before we create your account."],
  "company-1": ["Create your account", "Choose how you will use IntelliHire."],
  "company-2": ["Company details", "Candidates see this on your roles."],
};

// The first field with a problem, or for a group of choices the first thing in it that can be used.
const FIRST_WRONG = '[aria-invalid="true"], [data-invalid="true"] :is(input:not([type="file"]), button)';

export default function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const registerCandidate = useAuthStore((s) => s.registerCandidate);
  const registerCompany = useAuthStore((s) => s.registerCompany);

  const [step, setStep] = useState(1);
  const [dir, setDir] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const [form, setForm] = useState(() => {
    const r = searchParams.get("role");
    const target = searchParams.get("target"); // the role picked in the landing page search
    return {
      role: r === "individual" || r === "company" ? r : null,
      fullName: "", email: "", password: "", confirmPassword: "",
      desiredRole: ROLE_CATEGORIES.some((c) => c.roles.includes(target)) ? target : "", skills: [], linkedIn: "", github: "",
      cvFile: null, cvFileName: "", cvSize: 0,
      companyName: "", industry: "", phone: "", companySize: "", website: "", description: "",
      logoFile: null, logoPreview: null, primaryColor: "", secondaryColor: "",
    };
  });
  const upd = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => (e[field] ? { ...e, [field]: "" } : e));
  };

  const [pointed, setPointed] = useState(null); // the role looked at in the list, before it is picked
  const logoRef = useRef(null);
  const formRef = useRef(null);
  const headingRef = useRef(null);
  const focusNext = useRef(null);

  const steps = form.role === "company" ? COMPANY_STEPS : form.role ? CANDIDATE_STEPS : FIRST_STEPS;
  const panel = PANEL[form.role || "none"];

  // A new step starts at its title, a refused one at its first wrong field. Runs once that is on the page.
  useEffect(() => {
    const next = focusNext.current;
    if (!next) return;
    focusNext.current = null;
    if (next === "title") headingRef.current.focus({ preventScroll: true });
    else formRef.current.querySelector(FIRST_WRONG)?.focus();
  });

  const validate = (s) => {
    const e = {};
    if (s === 1) {
      if (!form.role) e.role = "Choose an account type to continue";
      if (!form.fullName.trim()) e.fullName = "Full name is required";
      if (!form.email) e.email = "Email is required";
      else if (!EMAIL_RX.test(form.email)) e.email = "Enter a valid email address";
      if (!form.password) e.password = "Password is required";
      else if (form.password.length < 8) e.password = "Use at least 8 characters";
      if (form.password !== form.confirmPassword) e.confirmPassword = "Passwords do not match";
    }
    if (s === 2 && form.role === "individual") {
      if (!form.desiredRole) e.desiredRole = "Select the role you are aiming for";
      if (form.skills.length === 0) e.skills = "Add at least one skill";
    }
    if (s === 2 && form.role === "company") {
      if (!form.companyName.trim()) e.companyName = "Company name is required";
      if (!form.industry) e.industry = "Select an industry";
      if (!USE_MOCK_API && !form.phone.trim()) e.phone = "Phone number is required";
      if (form.website && !/^https?:\/\/.+\..+/.test(form.website)) e.website = "Enter a full URL, including https://";
    }
    if (s === 3) {
      if (!form.linkedIn.trim()) e.linkedIn = "LinkedIn URL is required";
      else if (!form.linkedIn.includes("linkedin.com")) e.linkedIn = "Enter a LinkedIn profile URL";
      if (!form.github.trim()) e.github = "GitHub URL is required";
      else if (!form.github.includes("github.com")) e.github = "Enter a GitHub profile URL";
      if (!form.cvFileName) e.cv = "Upload your CV to continue";
    }
    setErrors(e);
    const ok = Object.keys(e).length === 0;
    if (!ok) focusNext.current = "wrong field";
    return ok;
  };

  const goTo = (n) => {
    setDir(n > step ? "next" : "back");
    setStep(n);
    setErrors({});
    focusNext.current = "title";
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const next = () => validate(step) && goTo(step + 1);
  const back = () => goTo(step - 1);

  const handleSubmit = async () => {
    setIsLoading(true);
    try {
      const account = { fullName: form.fullName.trim(), email: form.email.trim(), password: form.password, confirmPassword: form.confirmPassword };
      const result =
        form.role === "company"
          ? await registerCompany({
              ...account,
              companyName: form.companyName.trim(),
              industry: form.industry,
              phone: form.phone.trim(),
              companySize: form.companySize,
              website: form.website,
              description: form.description,
              logoFile: form.logoFile,
              primaryColor: form.primaryColor,
              secondaryColor: form.secondaryColor,
            })
          : await registerCandidate({
              ...account,
              targetRole: form.desiredRole,
              skills: form.skills,
              linkedinUrl: form.linkedIn.trim(),
              githubUrl: form.github.trim(),
              cvFile: form.cvFile,
            });
      if (result.success) {
        navigate("/verify-email", { replace: true, state: { email: account.email } });
        return;
      }
      // Show the server's message on the right input, and go back to the step that holds it.
      const fieldErrors = mapServerErrors(result.fieldErrors);
      const stepsWithErrors = Object.keys(fieldErrors).map((key) => STEP_OF[key]).filter(Boolean);
      if (stepsWithErrors.length) {
        const target = Math.min(...stepsWithErrors);
        if (target !== step) {
          setDir("back");
          setStep(target);
        }
      }
      setErrors({ ...fieldErrors, submit: result.error });
      if (stepsWithErrors.length) focusNext.current = "wrong field";
    } finally {
      setIsLoading(false);
    }
  };

  const isFinalStep = step === steps.length;
  const onSubmit = (e) => {
    e.preventDefault();
    if (isFinalStep) {
      if (validate(step)) handleSubmit();
    } else next();
  };

  const handleFile = (file) => {
    if (!file) return;
    if (!CV_EXTENSION_RX.test(file.name)) return setErrors((e) => ({ ...e, cv: "Upload a PDF or DOCX file" }));
    if (file.size > 5 * 1024 * 1024) return setErrors((e) => ({ ...e, cv: "File must be under 5 MB" }));
    setErrors((e) => ({ ...e, cv: "" }));
    setForm((f) => ({ ...f, cvFile: file, cvFileName: file.name, cvSize: file.size }));
  };

  const handleLogo = async (file) => {
    if (!file) return;
    try {
      const logo = await prepareLogo(file);
      setErrors((e) => ({ ...e, logo: "" }));
      setForm((f) => ({ ...f, logoFile: logo.file, logoPreview: logo.url }));
    } catch (problem) {
      setErrors((e) => ({ ...e, logo: problem.message }));
    }
  };

  const toggleSkill = (skill) =>
    upd("skills", form.skills.includes(skill) ? form.skills.filter((s) => s !== skill) : [...form.skills, skill].slice(0, MAX_SKILLS));

  // ─── Steps ────────────────────────────────────────────────────────────────

  const renderAccount = () => (
    <div className="space-y-6">
      <AccountType value={form.role} onChange={(role) => upd("role", role)} error={errors.role} />
      <AuthField label="Full name" autoComplete="name"
        value={form.fullName} onChange={(e) => upd("fullName", e.target.value)} error={errors.fullName} />
      <AuthField label={form.role === "company" ? "Work email" : "Email"} type="email" autoComplete="email"
        placeholder={form.role === "company" ? "you@company.com" : "you@example.com"}
        value={form.email} onChange={(e) => upd("email", e.target.value)} error={errors.email} />
      <div>
        <AuthField label="Password" type="password" autoComplete="new-password"
          value={form.password} onChange={(e) => upd("password", e.target.value)} error={errors.password}
          {...(!errors.password && { "aria-describedby": "password-rules" })} />
        <PasswordRules id="password-rules" password={form.password} />
      </div>
      <AuthField label="Confirm password" type="password" autoComplete="new-password"
        value={form.confirmPassword} onChange={(e) => upd("confirmPassword", e.target.value)} error={errors.confirmPassword}
        hint={form.confirmPassword && form.confirmPassword === form.password ? "Passwords match" : undefined} />
    </div>
  );

  const renderRoleSkills = () => (
    <div className="space-y-6">
      <RolePicker value={form.desiredRole} onChange={(role) => upd("desiredRole", role)} onPoint={setPointed} error={errors.desiredRole} />
      <SkillPicker key={form.desiredRole} role={form.desiredRole} skills={form.skills} max={MAX_SKILLS} onToggle={toggleSkill} error={errors.skills} />
    </div>
  );

  const renderCompany = () => (
    <div className="space-y-6">
      <AuthField label="Company name" autoComplete="organization"
        value={form.companyName} onChange={(e) => upd("companyName", e.target.value)} error={errors.companyName} />

      <div>
        <label htmlFor="industry" className="mb-2 block">Industry</label>
        <div className="relative">
          <select
            id="industry"
            value={form.industry}
            onChange={(e) => upd("industry", e.target.value)}
            aria-invalid={errors.industry ? "true" : undefined}
            className={`field cursor-pointer appearance-none pr-12 ${form.industry ? "" : "!text-[var(--grey-500)]"}`}
          >
            <option value="">Select an industry</option>
            {INDUSTRIES.map((i) => <option key={i} value={i} className="text-ink">{i}</option>)}
          </select>
          <ChevronDown size={20} strokeWidth={1.75} aria-hidden className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-ink" />
        </div>
        <FieldError>{errors.industry}</FieldError>
      </div>

      {!USE_MOCK_API && (
        <AuthField label="Your phone number" type="tel" placeholder="+92 300 1234567" autoComplete="tel"
          value={form.phone} onChange={(e) => upd("phone", e.target.value)} error={errors.phone}
          hint="The number our team can reach you on during review." />
      )}

      {USE_MOCK_API && (
        <>
          <div>
            <p className="auth-label mb-2">Team size <span className="font-normal">(employees)</span></p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Team size">
              {COMPANY_SIZES.map((s) => {
                const on = form.companySize === `${s} employees`;
                return (
                  <button key={s} type="button" role="radio" aria-checked={on} onClick={() => upd("companySize", on ? "" : `${s} employees`)} className={`auth-chip ${on ? "auth-chip-on" : ""}`}>{s}</button>
                );
              })}
            </div>
          </div>

          <AuthField label="Website" type="url" placeholder="https://yourcompany.com" autoComplete="url"
            value={form.website} onChange={(e) => upd("website", e.target.value)} error={errors.website} />

          <div>
            <label htmlFor="description" className="mb-2 block">About the company <span className="font-normal">(optional)</span></label>
            <div className="relative">
              <textarea
                id="description"
                rows={4}
                value={form.description}
                onChange={(e) => upd("description", e.target.value.slice(0, 500))}
                placeholder="Your mission, culture and what makes your team a great place to work."
                className="field !h-auto resize-none !pb-8"
              />
              <span className="pointer-events-none absolute bottom-2.5 right-3.5 text-[13px] tabular-nums text-[var(--grey-500)]">
                {form.description.length}/500
              </span>
            </div>
          </div>
        </>
      )}

      <fieldset className="space-y-5 border-t border-[var(--line)] pt-6">
        <legend className="float-left mb-5 w-full">Make it yours <span className="font-normal">(optional)</span></legend>
        <div className="clear-both">
          <input ref={logoRef} type="file" accept={LOGO_ACCEPT} aria-label="Logo file" hidden onChange={(e) => { handleLogo(e.target.files[0]); e.target.value = ""; }} />
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => logoRef.current?.click()}
              className={`flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-white p-1 transition-colors hover:border-ink ${form.logoPreview ? "border-[var(--line-strong)]" : "border-dashed border-[var(--grey-500)]"}`}
              aria-label={form.logoPreview ? "Change logo" : "Upload logo"}
            >
              {form.logoPreview ? (
                <img src={form.logoPreview} alt="Company logo preview" className="h-full w-full object-contain" />
              ) : (
                <ImagePlus size={24} strokeWidth={1.5} aria-hidden className="text-ink" />
              )}
            </button>
            <div className="min-w-0 text-[14px]">
              <p className="font-medium text-ink">Company logo</p>
              <p>{LOGO_HINT}</p>
              {form.logoPreview && (
                <button type="button" onClick={() => setForm((f) => ({ ...f, logoFile: null, logoPreview: null }))} className="link-brand mt-1">
                  Remove logo
                </button>
              )}
            </div>
          </div>
          <FieldError>{errors.logo}</FieldError>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <ColorField label="Primary colour" hint="Buttons, links and highlights" value={form.primaryColor} fallback={DEFAULT_COLORS.primaryColor} onChange={(v) => upd("primaryColor", v)} error={errors.primaryColor} />
          <ColorField label="Secondary colour" hint="Side menu and dark buttons" value={form.secondaryColor} fallback={DEFAULT_COLORS.secondaryColor} onChange={(v) => upd("secondaryColor", v)} error={errors.secondaryColor} />
        </div>
        <BrandPreview name={form.companyName.trim()} logo={form.logoPreview} primaryColor={form.primaryColor} secondaryColor={form.secondaryColor} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px]">
          <p>Your dashboard will look like this. You can change it later in Settings.</p>
          {(form.primaryColor || form.secondaryColor) && (
            <button type="button" onClick={() => setForm((f) => ({ ...f, primaryColor: "", secondaryColor: "" }))} className="link-brand">Use IntelliHire colours</button>
          )}
        </div>
      </fieldset>

      <AuthNotice>
        <strong className="font-medium">What happens next?</strong> Our team reviews new company accounts. Once approved, you can post roles and use every AI hiring tool.
      </AuthNotice>
    </div>
  );

  const renderLinks = () => (
    <div className="space-y-6">
      <AuthField label="LinkedIn profile" type="url" placeholder="https://linkedin.com/in/your-profile"
        value={form.linkedIn} onChange={(e) => upd("linkedIn", e.target.value)} error={errors.linkedIn} />
      <AuthField label="GitHub profile" type="url" placeholder="https://github.com/your-username"
        value={form.github} onChange={(e) => upd("github", e.target.value)} error={errors.github} />
      <CvDrop name={form.cvFileName} size={form.cvSize} onFile={handleFile} error={errors.cv}
        onRemove={() => setForm((f) => ({ ...f, cvFile: null, cvFileName: "", cvSize: 0 }))} />
    </div>
  );

  const renderReview = () => (
    <ReviewList
      onEdit={goTo}
      sections={[
        { title: "Account", step: 1, rows: [["Name", form.fullName], ["Email", form.email], ["Password", "••••••••"]] },
        { title: "Role and skills", step: 2, rows: [["Target role", form.desiredRole || "Not set"], ["Skills", form.skills.join(", ") || "None selected"]] },
        { title: "Profile", step: 3, rows: [["LinkedIn", form.linkedIn || "Not provided"], ["GitHub", form.github || "Not provided"], ["CV", form.cvFileName || "Not uploaded"]] },
      ]}
    />
  );

  const stepContent = () => {
    if (step === 1) return renderAccount();
    if (step === 2) return form.role === "company" ? renderCompany() : renderRoleSkills();
    if (step === 3) return renderLinks();
    return renderReview();
  };

  /** Beside the form: what it is filling in, and on the step of the role the drawer to pick it from. */
  const figure = () => {
    if (form.role === "company") return step === 1 ? { show: "applicants" } : { show: "company", company: form };
    if (form.role && step !== 2) return { show: "candidate", person: form, stamped: step === 4 };
    return { role: pointed ?? form.desiredRole, onRole: form.role ? (role) => upd("desiredRole", role) : undefined };
  };

  const [heading, sub] = STEP_TITLES[`${form.role === "company" ? "company" : "individual"}-${step}`] || ["Create your account", ""];

  return (
    <AuthLayout
      tab={step === 1 ? "register" : undefined} // later steps hold answers that leaving would lose
      headline={panel.headline}
      points={panel.points}
      figure={figure()}
    >
      <StepBar steps={steps} current={step} counted={Boolean(form.role)} onJump={goTo} />

      <div key={step} className={dir === "next" ? "animate-step-next" : dir === "back" ? "animate-step-back" : ""}>
        <h1 ref={headingRef} tabIndex={-1} className="display !outline-none">{heading}</h1>
        <p className="auth-lead">{sub}</p>

        <form ref={formRef} onSubmit={onSubmit} noValidate className="mt-8">
          {stepContent()}

          {errors.submit && (
            <AuthNotice tone="error" onDismiss={() => setErrors((e) => ({ ...e, submit: "" }))} className="mt-6 animate-shake">{errors.submit}</AuthNotice>
          )}

          <div className="mt-8 flex gap-3">
            {step > 1 && <button type="button" onClick={back} disabled={isLoading} className="btn-secondary">Back</button>}
            <button type="submit" disabled={isLoading} className="btn-primary min-w-0 flex-1">
              {isLoading ? <><LiquidWait /> Creating account…</> : isFinalStep ? "Create account" : "Continue"}
            </button>
          </div>
        </form>
      </div>
    </AuthLayout>
  );
}
