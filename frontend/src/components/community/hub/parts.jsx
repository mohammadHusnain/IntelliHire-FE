// Small pieces shared by the hub panels: a person's picture, a reason dialog, a menu and the reaction bar.
import { useId, useState } from "react";
import { Loader2, MoreHorizontal, SmilePlus } from "lucide-react";
import { Drawer } from "@/components/admin/primitives";
import { Badge } from "@/components/app/primitives";
import { InlineError } from "@/components/community/communityParts";
import { RESTRICT_DAYS, hubErrorText, reactionOf, REACTIONS } from "@/lib/communityHub";
import { initials } from "@/lib/candidateStats";

/** A person's picture, or their initials. With `onClick` it opens their profile. */
export function PersonAvatar({ person, size = 36, onClick }) {
  const name = person?.fullName || "Former member";
  const face = person?.avatarUrl ? (
    <img src={person.avatarUrl} alt="" className="h-full w-full object-cover" />
  ) : (
    <span className="text-[12px] font-semibold text-stone-600">{initials(name)}</span>
  );
  const box = (
    <span style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-stone-100">
      {face}
    </span>
  );
  if (!onClick || !person?.id) return box;
  return (
    <button type="button" onClick={onClick} aria-label={`Open ${name}'s profile`} className="shrink-0 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
      {box}
    </button>
  );
}

/** A person's name, with "Team" for the community team. */
export function PersonName({ person, onOpen, className = "" }) {
  const name = person?.fullName || "Former member";
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${className}`}>
      {onOpen && person?.id ? (
        <button type="button" onClick={onOpen} className="truncate text-[13px] font-semibold text-ink hover:underline">{name}</button>
      ) : (
        <span className="truncate text-[13px] font-semibold text-ink">{name}</span>
      )}
      {person?.role === "team" && <Badge tone="brand">Team{person.label ? ` · ${person.label}` : ""}</Badge>}
    </span>
  );
}

/**
 * Asks for a reason (and, when `withDays`, for how long) and runs `onSubmit({reason, days})`.
 * A failure stays inside the dialog in the server's own words; success closes it.
 */
export function ReasonDrawer({ title, subtitle, label = "Reason", placeholder = "", confirmLabel, withDays = false, intro, onSubmit, onClose }) {
  const [reason, setReason] = useState("");
  const [days, setDays] = useState(withDays ? "7" : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = useId();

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
    <Drawer title={title} subtitle={subtitle} onClose={onClose}>
      <div className="space-y-4">
        {intro && <p className="text-[13px] text-stone-600">{intro}</p>}
        <label htmlFor={id} className="block text-[12.5px] font-semibold text-stone-600">
          {label}
          <textarea id={id} value={reason} rows={4} maxLength={500} onChange={(e) => { setReason(e.target.value); setError(""); }} className="field mt-1.5 !h-auto py-2.5" placeholder={placeholder} />
        </label>
        {withDays && (
          <label className="block text-[12.5px] font-semibold text-stone-600">
            For how long
            <select value={days} onChange={(e) => setDays(e.target.value)} className="field mt-1.5">
              {RESTRICT_DAYS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        )}
        {error && <InlineError message={error} />}
        <div className="flex gap-2">
          <button type="button" onClick={submit} disabled={busy} className="btn-primary disabled:opacity-50">
            {busy && <Loader2 size={15} className="animate-spin" />} {confirmLabel}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
        </div>
      </div>
    </Drawer>
  );
}

/** A "more" button with a short list of actions: `items` are `{label, onClick, danger?}`; falsy items are skipped. */
export function MoreMenu({ items, label = "More actions" }) {
  const [open, setOpen] = useState(false);
  const shown = items.filter(Boolean);
  if (!shown.length) return null;
  return (
    <div className="relative">
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="icon-btn flex h-8 w-8 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 hover:text-ink">
        <MoreHorizontal size={16} />
      </button>
      {open && (
        <>
          <button type="button" aria-label="Close menu" tabIndex={-1} onClick={() => setOpen(false)} className="fixed inset-0 z-30 cursor-default" />
          <div role="menu" className="absolute right-0 z-40 mt-1 w-48 rounded-xl border border-[var(--line)] bg-white p-1 shadow-lg">
            {shown.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onClick={() => { setOpen(false); item.onClick(); }}
                className={`block w-full rounded-lg px-3 py-2 text-left text-[13px] hover:bg-stone-50 ${item.danger ? "text-red-700" : "text-ink"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * The reaction chips of a post or comment, and the button that changes mine.
 * `summary` is `{counts, total, mine}`; `onChange(kind | null)` returns a promise (null takes my reaction back).
 */
export function ReactionBar({ summary, onChange, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const mine = reactionOf(summary.mine);

  const choose = async (value) => {
    setOpen(false);
    setBusy(true);
    try {
      await onChange(summary.mine === value ? null : value);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex flex-wrap items-center gap-1.5">
      {Object.entries(summary.counts).map(([kind, n]) => (
        <span key={kind} title={reactionOf(kind)?.label} className="rounded-full bg-stone-100 px-2 py-0.5 text-[12px] text-stone-700">
          <span aria-hidden="true">{reactionOf(kind)?.emoji}</span> <span className="sr-only">{reactionOf(kind)?.label} </span>{n}
        </span>
      ))}
      <button
        type="button"
        disabled={disabled || busy}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-7 items-center gap-1 rounded-full border px-2.5 text-[12px] font-semibold disabled:opacity-50 ${mine ? "border-brand/40 bg-brand-soft/50 text-brand" : "border-[var(--line)] text-stone-600 hover:bg-stone-50"}`}
      >
        {mine ? <span aria-hidden="true">{mine.emoji}</span> : <SmilePlus size={14} />} {mine ? mine.label : "React"}
      </button>
      {open && (
        <div role="group" aria-label="Choose a reaction" className="absolute bottom-full left-0 z-30 mb-1 flex gap-1 rounded-full border border-[var(--line)] bg-white p-1 shadow-lg">
          {REACTIONS.map((r) => (
            <button
              key={r.value}
              type="button"
              aria-label={r.label}
              aria-pressed={summary.mine === r.value}
              onClick={() => choose(r.value)}
              className={`flex h-8 w-8 items-center justify-center rounded-full text-[17px] hover:bg-stone-100 ${summary.mine === r.value ? "bg-brand-soft" : ""}`}
            >
              {r.emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
