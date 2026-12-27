// The pieces that render one CV analysis (Module 6). Shared by the drawer on the CV analysis page and the panel on a
// candidate's profile, so the two can never drift apart.
import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { Badge, Notice, PageState, ScoreRow } from "@/components/app/primitives";
import { AI_NOTICE, analysisStateLabel, cvLabel, cvLabelTone, scoreText } from "@/lib/cvMap";

/** The four parts of the rule-based score (pipeline one), in the order the guide lists them. */
const SCORE_PARTS = [
  ["Skills", "skills"],
  ["Experience", "experience"],
  ["Education", "education"],
  ["Semantic fit (embeddings)", "semantic"],
];
/** What the AI review (pipeline two) rates, by its API keys. */
const REVIEW_CRITERIA = [
  ["Skills fit", "skills_fit"],
  ["Experience relevance", "experience_relevance"],
  ["Responsibilities fit", "responsibilities_fit"],
  ["Education fit", "education_fit"],
  ["Impact", "impact"],
];
const block = "border-t border-[var(--line)] pt-5";
const heading = "text-[14px] font-semibold leading-5 text-ink";

/** The overall score with the screening label the server derived for it. */
function ScoreSummary({ match, label }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="text-[40px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-ink">{match ? `${scoreText(match.score)}%` : "—"}</p>
      {label && <Badge tone={cvLabelTone(label)}>{cvLabel(label)}</Badge>}
    </div>
  );
}

/**
 * The final score is a blend of two pipelines: the rule-based one (skills, experience and education matched in code,
 * plus the cosine similarity of the CV and job embeddings) and the AI review of the whole CV against the whole job.
 */
function ScoreBreakdown({ match }) {
  const weights = match.weights_used || {};
  const aiWeight = match.ai_score != null ? Number(weights.ai_review ?? 0) : 0;
  return (
    <section className={block}>
      <h3 className={heading}>How the score is made</h3>
      <ul className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2">
        <ScoreRow label="Rule-based + embeddings" value={match.rule_score ?? match.score} text={scoreText(match.rule_score ?? match.score)} note={`${100 - aiWeight}% of the final score`} />
        <ScoreRow label="AI review" value={match.ai_score} text={scoreText(match.ai_score)} note={match.ai_score != null ? `${aiWeight}% of the final score` : "Did not run for this CV"} />
      </ul>
      <h3 className={`${heading} mt-6`}>Rule-based parts</h3>
      <ul className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {SCORE_PARTS.map(([label, key]) => <ScoreRow key={key} label={label} value={match[`${key}_score`]} text={scoreText(match[`${key}_score`])} detail={weights[key] != null && `weight ${weights[key]}`} />)}
      </ul>
    </section>
  );
}

function PlainList({ title, items }) {
  if (!items?.length) return null;
  return (
    <div>
      <p className="text-[13px] font-medium leading-5 text-ink">{title}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-[14px] leading-6 text-stone-600">{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </div>
  );
}

/** What the model wrote: its short explanation and its review, criterion by criterion. Never without the notice. */
function AiReview({ match }) {
  const review = match.ai_review?.criteria ? match.ai_review : null;
  if (!review && !match.explanation) return null;
  return (
    <section className={block}>
      <h3 className={heading}>What the AI says</h3>
      <p className="text-[13px] leading-5 text-stone-500">{AI_NOTICE}</p>
      {match.explanation && <p className="mt-3 text-[14px] leading-6 text-stone-700">{match.explanation}</p>}
      {review && (
        <div className="mt-3 space-y-5">
          {review.summary && <p className="text-[14px] leading-6 text-stone-700">{review.summary}</p>}
          <ul className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {REVIEW_CRITERIA.filter(([, key]) => review.criteria[key]).map(([label, key]) => (
              <ScoreRow key={key} label={label} value={review.criteria[key].score} text={scoreText(review.criteria[key].score)} note={review.criteria[key].evidence} />
            ))}
          </ul>
          <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            <PlainList title="Strengths" items={review.strengths} />
            <PlainList title="Concerns" items={review.concerns} />
          </div>
        </div>
      )}
    </section>
  );
}

/** Matched and missing skills as chips, which is how the guide's §6.5 asks for them. */
export function SkillChips({ title, values = [], tone }) {
  return (
    <section>
      <h3 className="text-[13px] font-medium leading-5 text-ink">{title}</h3>
      {values.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5">{values.map((skill) => <Badge key={skill} tone={tone}>{skill}</Badge>)}</div>
      ) : (
        <p className="mt-1 text-[13px] text-stone-500">None recorded</p>
      )}
    </section>
  );
}

export function AnalysisStateBadge({ status }) {
  const tone = status === "failed" ? "danger" : status === "manual_review" ? "warning" : status === "completed" ? "success" : "neutral";
  return <Badge tone={tone}>{analysisStateLabel(status)}</Badge>;
}

export function ParsedEntries({ title, values = [], render = (value) => value }) {
  if (!values?.length) return null;
  return (
    <section>
      <h3 className="text-[13px] font-medium leading-5 text-ink">{title}</h3>
      <ul className="mt-1 divide-y divide-[var(--line)] text-[14px] leading-6 text-stone-600">
        {values.map((value, index) => <li key={`${title}-${index}`} className="py-2 [overflow-wrap:anywhere]">{render(value)}</li>)}
      </ul>
    </section>
  );
}

const list = (...parts) => parts.filter(Boolean).join(", ");

/** Everything the extraction read out of the CV. */
function ParsedCv({ parsed = {} }) {
  const skills = (title, values) => values?.length > 0 && <SkillChips title={title} values={values} tone="neutral" />;
  return (
    <div className="space-y-5">
      {skills("Technical skills", parsed.technical_skills)}
      {skills("Soft skills", parsed.soft_skills)}
      <ParsedEntries title="Education" values={parsed.education} render={(item) => list(item.degree, item.institution, item.year, item.level)} />
      <ParsedEntries title="Experience" values={parsed.experience} render={(item) => list(item.role, item.company, item.start && item.end ? `${item.start} to ${item.end}` : item.start || item.end, item.summary)} />
      <ParsedEntries title="Projects" values={parsed.projects} render={(item) => list(item.name, item.summary)} />
      <ParsedEntries title="Achievements" values={parsed.achievements} />
    </div>
  );
}

/** One whole analysis. `retry` is the button to read the CV again, for whoever may press it; `fold`: what was read from the CV waits behind a button. */
export function CvAnalysis({ body, retry, fold = false }) {
  const [open, setOpen] = useState(!fold);
  const { match } = body;
  // A failed or unreadable CV has nothing read from it, so there is nothing to show.
  const hasParsed = Object.values(body.parsed || {}).some((value) => (Array.isArray(value) ? value.length > 0 : Boolean(value)));
  return (
    <div className="space-y-5">
      <ScoreSummary match={match} label={body.cv_label} />
      {/* §6.6: a score computed before the role's requirements or weights last changed. */}
      {match?.stale && (
        <p className="flex items-start gap-2 text-[13px] leading-5 text-amber-800">
          <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" /> This score was computed before the role&apos;s requirements or weights last changed.
        </p>
      )}
      {body.failure_reason && <Notice tone="warning" action={retry}>{body.failure_reason}</Notice>}
      {match && (
        <>
          <div className="grid gap-5 sm:grid-cols-2 sm:gap-8">
            <SkillChips title="Matched skills" values={match.matched_skills} tone="success" />
            <SkillChips title="Skills to review" values={match.missing_skills} tone="warning" />
          </div>
          <p className="text-[14px] leading-5 text-stone-600">Experience identified: {match.experience_years ?? 0} years</p>
          <AiReview match={match} />
          <ScoreBreakdown match={match} />
        </>
      )}
      {body.flags?.length > 0 && <SkillChips title="Review flags" values={body.flags.map((flag) => flag.replaceAll("_", " "))} tone="warning" />}
      {hasParsed && (
        <div className={block}>
          {fold && <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className="quiet-link">{open ? "Hide what was read from the CV" : "Show what was read from the CV"}</button>}
          {open && <div className={fold ? "mt-5" : ""}><ParsedCv parsed={body.parsed} /></div>}
        </div>
      )}
      {body.notice && <p className={`${block} text-[13px] leading-5 text-stone-500`}>{body.notice}</p>}
    </div>
  );
}

export const Loading = ({ label }) => <PageState title={label} className="!border-0 !p-10" />;
