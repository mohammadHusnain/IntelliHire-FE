// The pieces that render a community and its filters (Module 12).
// Shared by the company workspace and the candidate screens so the two cannot drift apart.
import { TriangleAlert } from "lucide-react";
import { Badge, Notice, PageState } from "@/components/app/primitives";
import {
  communityStatusLabel,
  communityStatusTone,
  discoveryStateLabel,
  discoveryStateTone,
  joinModeShort,
  noRestrictions,
} from "@/lib/communityMap";

export const Loading = ({ label }) => <PageState title={label} />;
export const InlineError = ({ message, onRetry }) => <Notice tone="danger" className="mt-3" onRetry={onRetry}>{message}</Notice>;
export const ErrorPanel = ({ message, onRetry }) => <PageState kind="error" message={message} onRetry={onRetry} />;

export function CommunityStatusBadge({ status }) {
  return <Badge tone={communityStatusTone(status)}>{communityStatusLabel(status)}</Badge>;
}

export function JoinModeBadge({ joinMode }) {
  return <Badge tone="neutral">{joinModeShort(joinMode)}</Badge>;
}

/** The candidate's own state on a community. Nothing is shown for "none". */
export function StateBadge({ state }) {
  const label = discoveryStateLabel(state);
  return label ? <Badge tone={discoveryStateTone(state)}>{label}</Badge> : null;
}

/** Who a community is for. An empty filter restricts nothing, and that is said in words. */
export function FilterChips({ filters, className = "" }) {
  if (noRestrictions(filters)) {
    return <p className={`text-[13px] leading-5 text-stone-500 ${className}`}>Open to every candidate, no requirements.</p>;
  }
  const years =
    filters.gradYearFrom && filters.gradYearTo
      ? `Graduating ${filters.gradYearFrom}–${filters.gradYearTo}`
      : filters.gradYearFrom
        ? `Graduating ${filters.gradYearFrom} or later`
        : filters.gradYearTo
          ? `Graduating ${filters.gradYearTo} or earlier`
          : "";
  return (
    <div className={`flex flex-wrap gap-1.5 ${className}`}>
      {filters.universities.map((value) => <Badge key={`u-${value}`} tone="neutral">{value}</Badge>)}
      {filters.degrees.map((value) => <Badge key={`d-${value}`} tone="neutral">{value}</Badge>)}
      {years && <Badge tone="neutral">{years}</Badge>}
      {filters.skills.length > 0 && (
        <Badge tone="neutral">{filters.skillMode === "all" ? "All of" : "Any of"}: {filters.skills.join(", ")}</Badge>
      )}
    </div>
  );
}

/**
 * Why a candidate does not qualify, in the server's own plain words (§12.3).
 * Never an error: it is the requirements, shown so they can be read. `theirs`: read by the company, about someone else.
 */
export function EligibilityNote({ eligible, reasons = [], theirs = false, className = "" }) {
  if (eligible === null || eligible === undefined) return null;
  if (eligible) return <p className={`text-[13px] leading-5 text-emerald-700 ${className}`}>{theirs ? "Meets the requirements." : "You meet the requirements."}</p>;
  return (
    <div className={`rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13px] leading-5 ${className}`}>
      <p className="flex items-start gap-2 font-medium text-amber-900">
        <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" /> {theirs ? "Does not meet the requirements" : "You do not meet the requirements yet"}
      </p>
      {reasons.length > 0 && (
        <ul className="mt-1 list-disc space-y-0.5 pl-10 text-amber-900">
          {reasons.map((reason) => <li key={reason}>{reason}</li>)}
        </ul>
      )}
    </div>
  );
}
