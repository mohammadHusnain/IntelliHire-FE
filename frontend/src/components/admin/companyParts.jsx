import { Badge } from "@/components/app/primitives";
import { ACCOUNT_STATUS, companyDecisions } from "@/lib/accountStatus";
import CompanyMark from "@/components/shared/CompanyMark";

export const CompanyLogo = ({ company, size = 40 }) => company.logo ? <CompanyMark name={company.companyName || company.name} logo={company.logo} size={size} /> : (
  <span aria-hidden className="flex shrink-0 items-center justify-center rounded-xl bg-ink text-[13px] font-semibold text-white" style={{ width: size, height: size }}>
    {(company.companyName || company.name || "?").slice(0, 2).toUpperCase()}
  </span>
);

/** An account that works is said in plain words; only the others get a colour. */
export const StatusBadge = ({ status }) =>
  status === "active" ? <span className="text-[14px] text-stone-600">Active</span> : <Badge tone={ACCOUNT_STATUS[status]?.tone || "neutral"}>{ACCOUNT_STATUS[status]?.label || status}</Badge>;

/** The decisions a company is open to, as buttons: quiet ones in a row of a list, full ones under its details. `rejectedAction`: see `companyDecisions`. */
export function CompanyActions({ c, full = false, card = false, setDialog, rejectedAction, disabled = false }) {
  const look = (main) => (full ? (main ? "btn-primary flex-1" : "btn-secondary flex-1") : `${main ? "btn-secondary" : "btn-ghost"} ${card ? "flex-1" : ""}`);
  return (
    <div className={`flex items-center gap-2 ${full || card ? "" : "justify-end"}`} onClick={(e) => e.stopPropagation()}>
      {companyDecisions(c.status, rejectedAction).map(({ kind, label, main }) => (
        <button key={kind} type="button" disabled={disabled} onClick={() => setDialog({ kind, company: c })} className={look(main)}>{label}</button>
      ))}
    </div>
  );
}
