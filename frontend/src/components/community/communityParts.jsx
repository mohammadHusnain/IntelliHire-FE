// The pieces that render a community, its filters, its people and its posts (Module 12).
// Shared by the company workspace and the candidate screens so the two cannot drift apart.
import { TriangleAlert } from "lucide-react";
import { Badge, Card, Notice, PageState } from "@/components/app/primitives";
import {
  communityStatusLabel,
  communityStatusTone,
  discoveryStateLabel,
  discoveryStateTone,
  joinModeShort,
  noRestrictions,
  postKindLabel,
  safeUrl,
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
 * Never an error: it is the requirements, shown so they can be read.
 */
export function EligibilityNote({ eligible, reasons = [], className = "" }) {
  if (eligible === null || eligible === undefined) return null;
  if (eligible) return <p className={`text-[13px] leading-5 text-emerald-700 ${className}`}>You meet the requirements.</p>;
  return (
    <div className={`rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13px] leading-5 ${className}`}>
      <p className="flex items-start gap-2 font-medium text-amber-900">
        <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" /> You do not meet the requirements yet
      </p>
      {reasons.length > 0 && (
        <ul className="mt-1 list-disc space-y-0.5 pl-10 text-amber-900">
          {reasons.map((reason) => <li key={reason}>{reason}</li>)}
        </ul>
      )}
    </div>
  );
}

/** A candidate as `profile_summary` gives them: never an email, a phone number or a CV. */
export function CandidateSummary({ candidate, extra }) {
  if (!candidate) return <p className="text-[12.5px] text-stone-400">Candidate unavailable</p>;
  return (
    <div className="min-w-0">
      <p className="truncate text-[13.5px] font-semibold text-ink">{candidate.name}</p>
      {candidate.headline && <p className="truncate text-[12px] text-stone-500">{candidate.headline}</p>}
      <p className="truncate text-[12px] text-stone-400">
        {[candidate.institution, candidate.degree].filter(Boolean).join(" · ") || "No education recorded"}
      </p>
      {candidate.skills.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {candidate.skills.slice(0, 8).map((skill) => <Badge key={skill} tone="neutral">{skill}</Badge>)}
        </div>
      )}
      {extra}
    </div>
  );
}

export function PostCard({ post, actions, footer }) {
  const link = safeUrl(post.applyUrl);
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="brand">{postKindLabel(post.kind)}</Badge>
            {post.closed && <Badge tone="neutral">Closed</Badge>}
            {post.status === "archived" && <Badge tone="neutral">Archived</Badge>}
          </div>
          <h3 className="mt-1.5 text-[14.5px] font-semibold text-ink">{post.title}</h3>
        </div>
        {actions}
      </div>
      <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-stone-600">{post.body}</p>
      {link && (
        <a href={link} target="_blank" rel="noreferrer noopener" className="mt-2 inline-block text-[12.5px] font-semibold text-brand hover:underline">
          How to apply
        </a>
      )}
      {footer}
    </Card>
  );
}
