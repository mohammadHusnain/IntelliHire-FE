// Small pieces shared by the hub panels: a person's picture and name, and a reason form.
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Badge, Drawer, FormField, Select } from "@/components/app/primitives";
import { InlineError } from "@/components/community/communityParts";
import { RESTRICT_DAYS, hubErrorText } from "@/lib/communityHub";
import { initials } from "@/lib/candidateStats";

/** A person's picture, or their initials. With `onClick` it opens their profile. */
export function PersonAvatar({ person, size = 36, onClick }) {
  const name = person?.fullName || "Former member";
  const face = person?.avatarUrl ? (
    <img src={person.avatarUrl} alt="" className="h-full w-full object-cover" />
  ) : (
    <span className="text-[12px] font-medium text-ink">{initials(name)}</span>
  );
  const box = (
    <span style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E7E2DB]">
      {face}
    </span>
  );
  if (!onClick || !person?.id) return box;
  return <button type="button" onClick={onClick} aria-label={`Open ${name}'s profile`} className="shrink-0 rounded-full">{box}</button>;
}

/** A person's name, and whose team they are on when they speak for the company. */
export function PersonName({ person, onOpen, className = "" }) {
  const name = person?.fullName || "Former member";
  const style = "max-w-full truncate text-[14px] font-semibold leading-5 text-ink";
  return (
    <span className={`inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-2 sm:flex-nowrap ${className}`}>
      {onOpen && person?.id ? <button type="button" onClick={onOpen} className={`${style} hover:underline`}>{name}</button> : <span className={style}>{name}</span>}
      {person?.role === "team" && <Badge className="!block min-w-0 max-w-full shrink-[20] truncate">{person.label ? `${person.label} team` : "Team"}</Badge>}
    </span>
  );
}

/**
 * Asks for a reason (and, when `withDays`, for how long) and runs `onSubmit({reason, days})`.
 * A failure stays inside the panel in the server's own words; success closes it.
 */
export function ReasonDrawer({ title, subtitle, label = "Reason", placeholder = "", confirmLabel, danger = false, withDays = false, intro, onSubmit, onClose }) {
  const [reason, setReason] = useState("");
  const [days, setDays] = useState(withDays ? "7" : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (!reason.trim()) return setError("Write a reason first.");
    setBusy(true);
    setError("");
    try {
      await onSubmit({ reason: reason.trim(), days: days || null });
    } catch (problem) {
      setError(hubErrorText(problem));
      setBusy(false);
    }
  };

  return (
    <Drawer
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={(
        <div className="flex gap-2">
          <button type="button" onClick={submit} disabled={busy} className={danger ? "btn-danger" : "btn-primary"}>
            {busy && <Loader2 size={16} className="animate-spin" />} {confirmLabel}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
        </div>
      )}
    >
      <div className="space-y-6">
        {intro && <p className="text-[14px] leading-6 text-stone-600">{intro}</p>}
        <FormField label={label} htmlFor="hub-reason" aside={`${reason.length} of 500`}>
          <textarea id="hub-reason" value={reason} rows={4} maxLength={500} onChange={(e) => { setReason(e.target.value); setError(""); }} className="field !h-auto py-2.5" placeholder={placeholder} />
        </FormField>
        {withDays && (
          <FormField label="How long">
            <Select label="For how long" value={days} onChange={setDays} options={RESTRICT_DAYS} />
          </FormField>
        )}
        {error && <InlineError message={error} />}
      </div>
    </Drawer>
  );
}
