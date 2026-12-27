// Small pieces shared by the hub panels: a person's picture and name, a reason form and the reactions.
import { useRef, useState } from "react";
import { Loader2, SmilePlus } from "lucide-react";
import { Badge, Drawer, FormField, Select } from "@/components/app/primitives";
import { InlineError } from "@/components/community/communityParts";
import useDismiss from "@/hooks/useDismiss";
import { RESTRICT_DAYS, hubErrorText, reactionOf, REACTIONS } from "@/lib/communityHub";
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

/**
 * The reactions of a post or comment, and the button that changes mine.
 * `summary` is `{counts, total, mine}`; `onChange(kind | null)` returns a promise (null takes my reaction back).
 */
export function ReactionBar({ summary, onChange, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const button = useRef(null);
  const box = useDismiss(open, () => setOpen(false));
  const mine = reactionOf(summary.mine);

  const choose = async (value) => {
    button.current.focus({ preventScroll: true });
    setOpen(false);
    setBusy(true);
    try {
      await onChange(summary.mine === value ? null : value);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={box} className="relative flex flex-wrap items-center gap-1">
      <button ref={button} type="button" disabled={disabled || busy} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={`btn-ghost !px-2 ${mine ? "!text-ink" : ""}`}>
        {mine ? <span aria-hidden="true">{mine.emoji}</span> : <SmilePlus size={16} aria-hidden />} {mine ? mine.label : "React"}
      </button>
      {Object.entries(summary.counts).map(([kind, n]) => (
        <span key={kind} title={reactionOf(kind)?.label} className="rounded-lg bg-stone-100 px-2 text-[13px] leading-6 tabular-nums text-stone-600">
          <span aria-hidden="true">{reactionOf(kind)?.emoji}</span> <span className="sr-only">{reactionOf(kind)?.label} </span>{n}
        </span>
      ))}
      {open && (
        <div role="group" aria-label="Choose a reaction" className="absolute bottom-full left-0 z-30 mb-1 flex gap-1 rounded-2xl border border-[var(--line)] bg-white p-1 shadow-float">
          {REACTIONS.map((r) => (
            <button
              key={r.value}
              type="button"
              aria-label={r.label}
              title={r.label}
              aria-pressed={summary.mine === r.value}
              onClick={() => choose(r.value)}
              className={`flex h-11 w-11 items-center justify-center rounded-xl text-[20px] transition-colors hover:bg-stone-100 focus-visible:!outline-offset-[-2px] sm:h-9 sm:w-9 ${summary.mine === r.value ? "bg-stone-200" : ""}`}
            >
              {r.emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
