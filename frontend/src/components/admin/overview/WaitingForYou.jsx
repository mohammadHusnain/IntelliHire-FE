import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Card, CardHeader } from "@/components/app/primitives";
import { CompanyActions, CompanyLogo } from "@/components/admin/companyParts";
import { relativeTime } from "@/lib/candidateStats";
import { ROUTES } from "@/config/routes";

/** What only an admin can settle: companies to approve, and the reports. `flags` is null while it is not known. */
export default function WaitingForYou({ companies, total, flags, busy, onDecide }) {
  return (
    <Card className="flex flex-col p-5 sm:p-6">
      <CardHeader
        title="Waiting for you"
        action={<Link to={ROUTES.ADMIN.COMPANIES} className="quiet-link shrink-0">{total > companies.length ? `All ${total} companies` : "All companies"}</Link>}
      />
      {companies.length > 0 ? (
        <ul className="mt-2 divide-y divide-[var(--line)]">
          {companies.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
              <CompanyLogo company={c} />
              <div className="min-w-0 flex-1 basis-40">
                <p className="truncate text-[14px] font-medium leading-5 text-ink">{c.companyName}</p>
                <p className="truncate text-[13px] leading-5 text-stone-500">{c.industry || "Industry not set"}, registered {relativeTime(c.createdAt)}</p>
              </div>
              <CompanyActions c={c} disabled={busy} setDialog={onDecide} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="py-6">
          <p className="text-[14px] font-medium text-ink">All reviewed</p>
          <p className="text-[14px] leading-6 text-stone-500">No employer account is waiting for a decision.</p>
        </div>
      )}
      <Link to={ROUTES.ADMIN.MODERATION} className="mt-auto flex min-h-[44px] items-center justify-between gap-3 border-t border-[var(--line)] pt-4 text-[14px] text-stone-600 transition-colors hover:text-ink">
        <span>{flags == null ? "Reports and flags" : flags ? <><b className="font-semibold text-ink">{flags}</b> open {flags === 1 ? "report" : "reports"}</> : "No open reports"}</span>
        <ChevronRight size={16} aria-hidden />
      </Link>
    </Card>
  );
}
