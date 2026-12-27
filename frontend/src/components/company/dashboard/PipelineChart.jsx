import { Link } from "react-router-dom";
import { APPLICATION_STATUSES } from "@/lib/applicationMap";
import { ROUTES } from "@/config/routes";

/** The people waiting for the team are orange, the ones on the way are black, the ones set aside are grey. */
const BAR = { submitted: "bg-brand", on_hold: "bg-[#C9C4BE]", rejected: "bg-[#C9C4BE]" };

/** Where every application is now: one bar per stage, with its number and share. A bar opens the people in it. */
export default function PipelineChart({ counts, total }) {
  return (
    <ul className="space-y-1">
      {APPLICATION_STATUSES.map((s) => {
        const n = counts[s.value] ?? 0;
        const share = total ? n / total : 0;
        return (
          <li key={s.value}>
            <Link to={`${ROUTES.COMPANY.CANDIDATES}?stage=${s.value}`} className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 rounded-xl px-2 py-2 transition-colors hover:bg-stone-50 sm:grid-cols-[112px_minmax(0,1fr)_88px]">
              <span className="text-[14px] leading-5 text-ink">{s.label}</span>
              <span aria-hidden className="order-last col-span-2 block h-6 overflow-hidden rounded bg-stone-100 sm:order-none sm:col-span-1 sm:h-8">
                <span className={`block h-full origin-left rounded-r ${BAR[s.value] || "bg-ink"}`} style={{ transform: `scaleX(${share})` }} />
              </span>
              <span className="text-right text-[14px] leading-5 tabular-nums text-stone-500"><span className="text-[16px] font-semibold text-ink">{n}</span> ({Math.round(share * 100)}%)</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
