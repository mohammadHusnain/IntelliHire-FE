import { useId } from "react";
import { Plus } from "lucide-react";

/** A row between two thin lines that opens to show more. `lead` stands before the title. */
export default function OpenRow({ open, onToggle, lead, title, className = "", children, ...rest }) {
  const id = useId();
  return (
    <div className="border-t border-[var(--line-strong)] last:border-b" {...rest}>
      <h3>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className={`lp-open flex w-full items-center gap-4 text-left ${className}`}>
          {lead}
          <span className="min-w-0 flex-1">{title}</span>
          <span className="lp-round" data-open={open}><Plus size={20} strokeWidth={1.75} aria-hidden /></span>
        </button>
      </h3>
      <div id={id} className="accordion-panel" data-open={open} inert={!open}>
        <div>{children}</div>
      </div>
    </div>
  );
}
