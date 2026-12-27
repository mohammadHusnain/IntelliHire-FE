import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Drawer, FormField } from "@/components/app/primitives";
import { companyApi } from "@/api/companyApi";
import { MEMBER_ROLES } from "@/lib/companyMap";
import { toast } from "@/store/toastStore";

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SERVER_NAME = { fullName: "full_name", email: "email", role: "role", jobTitle: "job_title" };

/** Invite someone to the workspace. They get an email with a link to set a password. */
export default function InviteDrawer({ onSent, onClose }) {
  const [form, setForm] = useState({ email: "", fullName: "", role: "recruiter", jobTitle: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const invitation = { ...form, email: form.email.trim(), fullName: form.fullName.trim(), jobTitle: form.jobTitle.trim() };
    const found = {};
    if (!invitation.fullName) found.fullName = "Enter their full name";
    if (!invitation.email) found.email = "Enter their email";
    else if (!EMAIL_RX.test(invitation.email)) found.email = "Enter a valid email address";
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await companyApi.invite(invitation);
      toast({ title: "Invitation sent", message: `We emailed ${invitation.email} a link that is valid for a limited time.` });
      onSent();
    } catch (error) {
      const refused = error.fieldErrors || {};
      setErrors({ ...Object.fromEntries(Object.entries(SERVER_NAME).map(([key, name]) => [key, refused[name]?.[0] || ""])), form: Object.keys(refused).length ? "" : error.message });
      setBusy(false);
    }
  };

  const props = (key) => ({
    id: `invite-${key}`,
    value: form[key],
    "aria-invalid": errors[key] ? "true" : undefined,
    className: "field",
    onChange: (e) => {
      setForm((f) => ({ ...f, [key]: e.target.value }));
      setErrors((er) => ({ ...er, [key]: "", form: "" }));
    },
  });
  const field = (key) => ({ htmlFor: `invite-${key}`, error: errors[key] });

  return (
    <Drawer
      title="Invite a teammate"
      subtitle="They get an email with a link to set a password"
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button type="submit" form="invite-form" disabled={busy} className="btn-primary">{busy && <Loader2 size={16} className="animate-spin" />} Send invitation</button>
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
        </div>
      }
    >
      <form id="invite-form" onSubmit={submit} noValidate className="space-y-5">
        <FormField label="Full name" {...field("fullName")}><input {...props("fullName")} autoComplete="off" autoFocus /></FormField>
        <FormField label="Work email" {...field("email")}><input {...props("email")} type="email" autoComplete="off" /></FormField>
        <FormField label="Role" {...field("role")}>
          <select {...props("role")} className="field cursor-pointer">
            {MEMBER_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
          <p className="mt-2 text-[13px] leading-5 text-stone-500">{MEMBER_ROLES.find((r) => r.value === form.role)?.hint}.</p>
        </FormField>
        <FormField label="Job title" aside="Optional" {...field("jobTitle")}><input {...props("jobTitle")} maxLength={100} /></FormField>
        {errors.form && <p role="alert" className="text-[13px] text-red-700">{errors.form}</p>}
      </form>
    </Drawer>
  );
}
