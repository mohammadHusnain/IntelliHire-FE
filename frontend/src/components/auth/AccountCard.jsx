import { useRef } from "react";
import { Building2, Check, FileText, User } from "lucide-react";
import LiquidDrop from "@/components/shared/LiquidDrop";
import useTilt from "@/hooks/useTilt";

const CHIPS = 5;
const bare = (url) => url.trim().replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
const initials = (name) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/** A line of the card. While there is nothing to write it is a grey bar, which draws back once there is. */
const Fill = ({ spot, value, bar, className = "" }) => (
  <span data-spot={spot} data-filled={Boolean(value)} className={`auth-fill ${className}`} style={{ "--bar": bar }}>{value}</span>
);

const Row = ({ spot, label, value, icon: Icon }) => (
  <div className="flex h-11 items-center gap-4 text-[15px]">
    <dt className="w-20 shrink-0">{label}</dt>
    <dd className="flex min-w-0 flex-1 items-center gap-2 text-ink">
      {Icon && value && <Icon size={16} strokeWidth={1.75} className="shrink-0" />}
      <Fill spot={spot} value={value} bar="70%" className="flex-1" />
    </dd>
    <span className="auth-tick" data-on={Boolean(value)}><Check size={12} strokeWidth={3} /></span>
  </div>
);

/** The sheet itself: it leans to the mouse, and a drop of ink on its edge marks what comes `next`. */
function Sheet({ next, count, children }) {
  const sheet = useRef(null);
  useTilt(sheet);
  return (
    <div ref={sheet} className="auth-card" aria-hidden="true">
      {children}
      <p className="flex items-center gap-4 pt-5 text-[14px] text-[var(--grey-500)]">
        <span className="flex flex-1 gap-1">
          {Array.from({ length: count.of }, (_, n) => <i key={n} className="auth-inkline" data-on={n < count.done} />)}
        </span>
        <span className="tabular-nums">{count.done} of {count.of}</span>
      </p>
      <LiquidDrop at={next} r={6} place={(box) => {
        const line = next && box.querySelector(`[data-spot="${next}"]`);
        return line ? [0, line.offsetTop + line.offsetHeight / 2] : null;
      }} />
    </div>
  );
}

/** What has been filled in of `parts`, and the first part that has not. */
const progress = (parts) => ({
  next: parts.find(([, value]) => !value)?.[0] ?? null,
  count: { done: parts.filter(([, value]) => value).length, of: parts.length },
});

/** The candidate's own card, filled in by the form beside it. Of `person`, the form, only what is written on it is read. */
export function CandidateCard({ person: { fullName, desiredRole, skills, linkedIn, github, cvFileName }, stamped }) {
  const name = fullName.trim();
  const links = { linkedIn: linkedIn.includes("linkedin.com") && bare(linkedIn), github: github.includes("github.com") && bare(github) };
  const state = progress([["name", name], ["role", desiredRole], ["skills", skills.length], ["linkedIn", links.linkedIn], ["github", links.github], ["cv", cvFileName]]);
  return (
    <Sheet {...state}>
      <div className="flex items-center gap-4 pb-5">
        <span className="auth-face" data-on={Boolean(name)}>{name ? initials(name) : <User size={28} strokeWidth={1.5} />}</span>
        <span className="min-w-0 flex-1">
          <Fill spot="name" value={name} bar="80%" className="text-[24px] font-medium leading-[1.25] tracking-[-0.02em] text-ink" />
          <Fill spot="role" value={desiredRole} bar="55%" className="mt-1 text-[16px]" />
        </span>
      </div>
      <div data-spot="skills" className="auth-chips">
        {skills.slice(0, CHIPS).map((skill) => <span key={skill}>{skill}</span>)}
        {skills.length > CHIPS && <span key="more">+{skills.length - CHIPS}</span>}
        {!skills.length && [72, 96, 64].map((w) => <i key={w} style={{ width: w }} />)}
      </div>
      <dl className="border-b border-[var(--line)] py-2">
        <Row spot="linkedIn" label="LinkedIn" value={links.linkedIn} />
        <Row spot="github" label="GitHub" value={links.github} />
        <Row spot="cv" label="CV" value={cvFileName} icon={FileText} />
      </dl>
      {stamped && !state.next && <span className="auth-stamp">Complete</span>}
    </Sheet>
  );
}

/** The company's first job page, with the name and details from the form. */
export function CompanyCard({ company: { companyName, industry, phone, companySize, website, logoPreview } }) {
  const name = companyName.trim();
  const state = progress([["name", name], ["industry", industry], ["contact", phone.trim() || companySize || website]]);
  return (
    <Sheet {...state}>
      <div className="flex items-center gap-4 pb-5">
        <span className="auth-face !rounded-[14px]" data-on={Boolean(name || logoPreview)}>
          {logoPreview ? <img src={logoPreview} alt="" className="h-full w-full bg-white object-contain p-1" /> : name ? initials(name) : <Building2 size={28} strokeWidth={1.5} />}
        </span>
        <span className="min-w-0 flex-1">
          <Fill spot="name" value={name} bar="80%" className="text-[24px] font-medium leading-[1.25] tracking-[-0.02em] text-ink" />
          <Fill spot="industry" value={industry} bar="45%" className="mt-1 text-[16px]" />
        </span>
      </div>
      <div data-spot="contact" className="border-y border-[var(--line)] py-5">
        <p className="text-[14px] text-[var(--grey-500)]">Your first role</p>
        <Fill bar="62%" className="mt-2 text-[20px]" />
        <Fill bar="90%" className="mt-1 text-[15px]" />
        <Fill bar="74%" className="text-[15px]" />
        <span className="mt-4 inline-flex h-10 items-center rounded-full bg-ink px-5 text-[15px] font-medium text-white">Apply</span>
      </div>
    </Sheet>
  );
}
