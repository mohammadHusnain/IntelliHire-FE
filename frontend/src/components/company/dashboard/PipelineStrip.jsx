import { Link } from "react-router-dom";
import { APPLICATION_STATUSES } from "@/lib/applicationMap";
import { ROUTES } from "@/config/routes";

/** The hiring stages in one row, each with how many people are in it now. A stage opens the candidates in it. `counts` is keyed by status. */
export default function PipelineStrip({ counts, total }) {
  return (
    <nav aria-label="Hiring stages" className="stat-strip stat-strip-md">
      {APPLICATION_STATUSES.map((s) => {
        const n = counts[s.value] ?? 0;
        return (
          <Link key={s.value} to={`${ROUTES.COMPANY.CANDIDATES}?stage=${s.value}`} className="group block px-3 py-4 xl:px-4 transition-colors hover:!bg-stone-50 focus-visible:!outline-offset-[-3px]">
            <span className="block whitespace-nowrap text-[13px] leading-5 text-stone-500 group-hover:text-ink">{s.label}</span>
            <span className={`mt-1 block text-[28px] font-semibold leading-9 tracking-[-0.015em] tabular-nums ${n ? "text-ink" : "text-stone-500"}`}>{n}</span>
            <span aria-hidden className="mt-2 block h-1 overflow-hidden rounded-full bg-stone-100">
              <span className={`block h-1 origin-left rounded-full ${s.value === "submitted" ? "bg-brand" : "bg-ink"}`} style={{ transform: `scaleX(${total ? n / total : 0})` }} />
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
