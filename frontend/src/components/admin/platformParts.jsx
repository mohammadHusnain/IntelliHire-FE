// Shared pieces of the platform admin panel (Module 13).
import { useId, useState } from "react";
import { Flag, Loader2, RefreshCw } from "lucide-react";
import { Badge, Drawer, FormField, Notice, PageState } from "@/components/app/primitives";
import { REASON_MAX, ago, countLabel, flagSourceLabel, flagStatusLabel, flagStatusTone, reasonError } from "@/lib/platformMap";
import { toast } from "@/store/toastStore";

/** Still loading, inside a side panel or a card. A whole page uses PageState. */
export const Loading = ({ label }) => (
  <p role="status" className="flex items-center gap-2 py-6 text-[14px] text-stone-500"><Loader2 size={18} aria-hidden className="animate-spin" /> {label}</p>
);
export const InlineError = ({ message, onRetry }) => <Notice tone="danger" onRetry={onRetry}>{message}</Notice>;
export const ErrorPanel = ({ message, onRetry }) => <PageState kind="error" message={message} onRetry={onRetry} />;

/** Counts keyed by a server enum, in one line that wraps. Zero is a real answer. */
export function Counts({ counts, labelOf = countLabel, empty = "Nothing yet." }) {
  const entries = Object.entries(counts || {});
  if (!entries.length) return <p className="text-[14px] leading-6 text-stone-500">{empty}</p>;
  return (
    <p className="flex flex-wrap gap-x-5 text-[14px] leading-6 text-stone-600">
      {entries.map(([key, value]) => <span key={key}>{labelOf(key)}: <b className="font-semibold tabular-nums text-ink">{value}</b></span>)}
    </p>
  );
}

/** A named part of a side panel. */
export function Section({ title, children }) {
  return (
    <section>
      <h3 className="mb-2 text-[14px] font-semibold leading-5 text-ink">{title}</h3>
      {children}
    </section>
  );
}

export const FlagStatusBadge = ({ status }) => <Badge tone={flagStatusTone(status)}>{flagStatusLabel(status)}</Badge>;

/** The open flags the server attaches to a user, company, job or community. */
export function OpenFlags({ flags }) {
  return (
    <Section title="Open flags">
      {!flags?.length ? (
        <p className="text-[14px] text-stone-500">No open flags.</p>
      ) : (
        <ul className="space-y-2">
          {flags.map((flag) => (
            <li key={flag.id} className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[14px] leading-6 text-ink">
              <p>{flag.reason}</p>
              <p className="text-[13px] leading-5 text-stone-600">{flagSourceLabel(flag.source)}, {ago(flag.created_at)}{flag.status === "reviewing" && ", being reviewed"}</p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Puts something in the moderation queue, with a reason. `send(reason)` does it; `explain` words the server's refusal. */
export function FlagForReview({ send, onFlagged, label = "Flag for review", message = "It is in the moderation queue now.", explain = (problem) => problem.message, quiet = false }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = useId();

  const raise = async () => {
    const missing = reasonError(reason);
    if (missing) return setError(missing);
    setBusy(true);
    setError("");
    try {
      await send(reason.trim());
      toast({ title: "Flagged for review", message });
      setOpen(false);
      setReason("");
      onFlagged();
    } catch (problem) {
      setError(explain(problem));
    } finally {
      setBusy(false);
    }
  };

  if (!open) return <button type="button" onClick={() => setOpen(true)} className={quiet ? "quiet-link !text-[13px]" : "btn-secondary"}>{!quiet && <Flag size={16} aria-hidden />} {label}</button>;
  return (
    <div className="space-y-3">
      <FormField label="Why does this need review?" htmlFor={id} error={error}>
        <textarea id={id} value={reason} rows={3} maxLength={REASON_MAX} onChange={(e) => { setReason(e.target.value); setError(""); }} className="field !h-auto py-2.5" autoFocus />
      </FormField>
      <div className="flex gap-2">
        <button type="button" onClick={raise} disabled={busy} className="btn-primary">{busy && <Loader2 size={16} className="animate-spin" />} Raise flag</button>
        <button type="button" onClick={() => { setOpen(false); setError(""); }} className="btn-secondary">Cancel</button>
      </div>
    </div>
  );
}

/** Two days, "from" and "to". `names` are what a screen reader calls them. */
export function DateRange({ from, to, onFrom, onTo, names = ["From", "To"], limited = false }) {
  const box = "field min-w-0 flex-1 sm:!w-[150px] sm:flex-none";
  return (
    <div className="flex w-full items-center gap-2 text-[14px] text-stone-500 sm:w-auto">
      <input type="date" aria-label={names[0]} title={names[0]} value={from} max={limited ? to : undefined} onChange={(e) => onFrom(e.target.value)} className={box} />
      to
      <input type="date" aria-label={names[1]} title={names[1]} value={to} min={limited ? from : undefined} onChange={(e) => onTo(e.target.value)} className={box} />
    </div>
  );
}

export function RefreshButton({ label, onClick }) {
  return <button type="button" onClick={onClick} aria-label={label} title={label} className="btn-secondary !w-[var(--btn-h)] shrink-0 !px-0"><RefreshCw size={16} aria-hidden /></button>;
}

/** A side panel that loads its own details: `children(data)` draws them. */
export function DetailDrawer({ remote, loading, children, ...drawer }) {
  return (
    <Drawer {...drawer}>
      {remote.data ? <div className="space-y-6">{children(remote.data)}</div> : remote.status === "error" ? <InlineError message={remote.error.message} onRetry={remote.reload} /> : <Loading label={loading} />}
    </Drawer>
  );
}

/** The first cell of an admin table: what it is, and a quieter line under it. The name opens the row from the keyboard too. */
export function NameCell({ name, sub, picture, onOpen }) {
  return (
    <div className="flex items-center gap-3">
      {picture}
      <div className="min-w-0 max-w-[320px]">
        <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(); }} className="block max-w-full truncate text-left font-medium leading-5 text-ink">{name}</button>
        {sub && <p className="truncate text-[13px] leading-5 text-stone-500">{sub}</p>}
      </div>
    </div>
  );
}

/** A row of an admin table on a phone: two lines, all of it opens the details. `aside`: its state; `menu`: what is done rarely. */
export function RowCard({ name, sub, picture, aside, menu, onOpen, children }) {
  return (
    <div className="surface p-4">
      <div className="relative flex items-center gap-3">
        {picture}
        <div className="min-w-0 flex-1">
          <button type="button" onClick={onOpen} className="block max-w-full truncate text-left text-[14px] font-medium leading-5 text-ink after:absolute after:inset-0 after:content-['']">{name}</button>
          {sub && <p className="truncate text-[13px] leading-5 text-stone-500">{sub}</p>}
        </div>
        {aside && <div className="shrink-0 text-[13px] text-stone-500">{aside}</div>}
        {menu && <div className="relative z-10 -my-2 -mr-2 shrink-0">{menu}</div>}
      </div>
      {children && <div className="mt-3 border-t border-[var(--line)] pt-3">{children}</div>}
    </div>
  );
}
