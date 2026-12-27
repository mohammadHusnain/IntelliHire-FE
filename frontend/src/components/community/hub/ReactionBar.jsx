import { useRef, useState } from "react";
import { SmilePlus } from "lucide-react";
import useDismiss from "@/hooks/useDismiss";
import { reactionOf, REACTIONS } from "@/lib/communityHub";
import Reactors from "./Reactors";

/**
 * The reactions of a post or comment (`type`, `id`): the button that changes mine, and the counts, which open who reacted.
 * `summary` is `{counts, total, mine}`; `onChange(kind | null)` returns a promise (null takes my reaction back).
 */
export default function ReactionBar({ type, id, summary, onChange, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState(false);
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
      {summary.total > 0 && (
        <button type="button" onClick={() => setWho(true)} aria-label={`${summary.total} ${summary.total === 1 ? "reaction" : "reactions"}, see who reacted`} title="See who reacted" className="btn-ghost !gap-1 !px-1">
          {Object.entries(summary.counts).map(([kind, n]) => (
            <span key={kind} className="rounded-lg bg-stone-100 px-2 text-[13px] font-normal leading-6 tabular-nums text-stone-600">
              <span aria-hidden="true">{reactionOf(kind)?.emoji}</span> {n}
            </span>
          ))}
        </button>
      )}
      {who && <Reactors type={type} id={id} total={summary.total} onClose={() => setWho(false)} />}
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
