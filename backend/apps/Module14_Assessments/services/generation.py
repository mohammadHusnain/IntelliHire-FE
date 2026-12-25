"""The AI question generation engine, and the configuration side of an assessment (create, retry, delete).

A test of N questions is built from several small model calls (a long single answer is slow, gets cut off and repeats
itself). After each call the questions are validated and de-duplicated in code; if the test is still short another call
asks for the missing ones, up to ASSESSMENT_MAX_ROUNDS calls. No database transaction is open during a model call.
"""
import logging
import math
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.common.errors import violated_constraint
from apps.Module1_Authentication.models import User
from apps.Module5_Foundation.ai import llm
from apps.Module5_Foundation.ai.errors import AIConfigurationError, AIError, AIPolicyBlocked
from apps.Module5_Foundation.ai.prompts import wrap_untrusted
from apps.Module5_Foundation.events import log_event

from ..models import Assessment, AssessmentQuestion, Difficulty, GenerationStatus
from . import validation

logger = logging.getLogger(__name__)

ONE_GENERATING = "assessment_one_generating_per_owner"
MIXED_SHARES = (("beginner", 0.3), ("intermediate", 0.5), ("advanced", 0.2))
ASKED_STEMS = 60  # how many earlier questions are listed to the model so it does not repeat them
STEM_CHARS = 120


class GenerationInProgress(Exception):
    def __init__(self, assessment_id):
        self.assessment_id = assessment_id


class DailyLimitReached(Exception):
    def __init__(self, resets_at):
        self.resets_at = resets_at


def difficulty_plan(difficulty, count):
    """How many questions of each level a test has: all one level, or 30% / 50% / 20% for a mixed test."""
    if difficulty != Difficulty.MIXED.value:
        return {difficulty: count}
    plan = {name: int(count * share) for name, share in MIXED_SHARES}
    # Rounding down loses a few questions: hand them back to the middle level first, then the others.
    for name in ("intermediate", "beginner", "advanced"):
        if sum(plan.values()) >= count:
            break
        plan[name] += 1
    while sum(plan.values()) < count:
        plan["intermediate"] += 1
    return {name: n for name, n in plan.items() if n}


def remaining_plan(plan, kept):
    """What is still missing, level by level, given the questions already kept."""
    have = {}
    for question in kept:
        have[question["difficulty"]] = have.get(question["difficulty"], 0) + 1
    return {name: max(n - have.get(name, 0), 0) for name, n in plan.items()}


def _spread(counts):
    """The levels evenly interleaved ({"beginner": 3, "advanced": 1} -> beginner, advanced, beginner, beginner...) so that
    every call, not only the last, gets a mix of levels."""
    slots = [((i + 0.5) / n, order, name) for order, (name, n) in enumerate(counts.items()) for i in range(n)]
    return [name for _, _, name in sorted(slots)]


def next_levels(plan, kept, count, size, difficulty):
    """The levels to request in the next call (`size` questions at most), like ["beginner", "beginner", "advanced"].

    A model that ignores the plan must not make us ask for more than is missing: the number asked for is always
    `count` minus what is kept, and levels the plan no longer needs are filled with the test's own level.
    """
    needed = count - len(kept)
    levels = _spread(remaining_plan(plan, kept))
    filler = Difficulty.INTERMEDIATE.value if difficulty == Difficulty.MIXED.value else difficulty
    levels += [filler] * (needed - len(levels))
    return levels[: min(size, max(needed, 0))]


def _plan_text(levels):
    counts = {}
    for name in levels:
        counts[name] = counts.get(name, 0) + 1
    return ", ".join(f"{n} {name}" for name, n in counts.items())


def _day_ago(now):
    return now - timedelta(hours=24)


def _used(user, now):
    return Assessment.objects.filter(owner=user, created_at__gte=_day_ago(now)).count()


@transaction.atomic
def create(user, values):
    """Store the form and mark the test as being written. The caller starts the background task after the commit.

    Raises GenerationInProgress (409) or DailyLimitReached (429).
    """
    now = timezone.now()
    User.objects.select_for_update().get(pk=user.pk)  # one create at a time per candidate: the allowance is counted under this lock
    running = Assessment.objects.filter(owner=user, generation_status=GenerationStatus.GENERATING, deleted_at__isnull=True).first()
    if running:
        raise GenerationInProgress(running.pk)
    if _used(user, now) >= settings.ASSESSMENTS_PER_DAY:
        oldest = Assessment.objects.filter(owner=user, created_at__gte=_day_ago(now)).order_by("created_at").first()
        raise DailyLimitReached(oldest.created_at + timedelta(hours=24))
    try:
        with transaction.atomic():
            assessment = Assessment.objects.create(
                owner=user, title=values["title"], job_role=values["job_role"], job_description=values.get("job_description", ""),
                skills=list(values["skills"]), difficulty=values["difficulty"], question_count=values["question_count"],
                duration_minutes=values["duration_minutes"], instructions=values.get("instructions", ""),
            )  # fmt: skip
    except IntegrityError as exc:
        if violated_constraint(exc) == ONE_GENERATING:
            raise GenerationInProgress(None) from exc
        raise
    log_event(
        "assessment.created", summary="Assessment created", actor=user, target=assessment,
        metadata={"questions": assessment.question_count, "difficulty": assessment.difficulty},
    )  # fmt: skip
    return assessment


@transaction.atomic
def retry(assessment):
    """Write a failed test again from the same form. Returns False if it is not failed (nothing to do)."""
    assessment = Assessment.objects.select_for_update().get(pk=assessment.pk)
    if assessment.generation_status != GenerationStatus.FAILED or assessment.deleted_at:
        return False
    if Assessment.objects.filter(owner=assessment.owner, generation_status=GenerationStatus.GENERATING, deleted_at__isnull=True).exists():
        raise GenerationInProgress(None)
    assessment.generation_status = GenerationStatus.GENERATING
    assessment.generation_error = ""
    assessment.generation_started_at = timezone.now()
    assessment.save(update_fields=["generation_status", "generation_error", "generation_started_at"])
    return True


@transaction.atomic
def delete(assessment, user):
    """Delete means delete: the text, the questions and every attempt go; an empty hidden shell keeps the daily count honest."""
    assessment = Assessment.objects.select_for_update().get(pk=assessment.pk)
    assessment.questions.all().delete()
    assessment.attempts.all().delete()
    assessment.title = assessment.job_role = ""
    assessment.job_description = assessment.instructions = ""
    assessment.skills = []
    assessment.deleted_at = timezone.now()
    if assessment.generation_status == GenerationStatus.GENERATING:
        assessment.generation_status = GenerationStatus.FAILED
        assessment.generation_error = "deleted"
    assessment.save()
    log_event("assessment.deleted", summary="Assessment deleted", actor=user, target=assessment)


def _fail(assessment_id, code):
    Assessment.objects.filter(pk=assessment_id, generation_status=GenerationStatus.GENERATING).update(
        generation_status=GenerationStatus.FAILED, generation_error=code
    )


def _variables(assessment, count, levels, kept):
    stems = [q["text"][:STEM_CHARS] for q in kept[-ASKED_STEMS:]]
    topics = sorted({q["topic"] for q in kept}, key=str.casefold)
    return {
        "job_role": assessment.job_role,
        "skills": ", ".join(assessment.skills),
        "count": count,
        "difficulty_plan": _plan_text(levels),
        "existing_topics": ", ".join(topics) or "none yet",
        "job_description": wrap_untrusted("job_description", assessment.job_description or "(none given)"),
        "instructions": wrap_untrusted("extra_instructions", assessment.instructions or "(none)"),
        "already_asked": "\n".join(f"- {s}" for s in stems) or "(nothing yet)",
    }


def build_questions(assessment):
    """Call the model until the test is full or the calls run out. Returns (questions, error_code); the code is
    empty when nothing went wrong, and may accompany a partial test."""
    plan = difficulty_plan(assessment.difficulty, assessment.question_count)
    kept, error = [], ""
    for _ in range(settings.ASSESSMENT_MAX_ROUNDS):
        levels = next_levels(plan, kept, assessment.question_count, settings.ASSESSMENT_BATCH_SIZE, assessment.difficulty)
        if not levels:
            break
        try:
            data = llm.generate_json(
                "assessment_questions", _variables(assessment, len(levels), levels, kept), related=assessment, feature="assessment_questions"
            )
        except AIPolicyBlocked:
            return kept, "content_blocked"
        except AIConfigurationError:
            return kept, "ai_not_configured"
        except AIError:
            error = "ai_unavailable"  # keep what is already written and let the next round try again
            if not kept:
                return kept, error
            continue
        error = ""
        fresh = validation.accept(data.get("questions"), kept, fallback_difficulties=levels, skills=assessment.skills)
        if assessment.difficulty != Difficulty.MIXED.value:
            fresh = [{**q, "difficulty": assessment.difficulty} for q in fresh]  # a single-level test is that level, whatever the model labelled
        kept.extend(fresh[: assessment.question_count - len(kept)])
    return kept, error


def generate(assessment_id):
    """The background job: write the questions of one assessment and make it ready (or failed with a reason).

    Safe to run twice: only a test still marked as generating is touched, and the questions are written once.
    """
    assessment = Assessment.objects.filter(pk=assessment_id, deleted_at__isnull=True).first()
    if assessment is None or assessment.generation_status != GenerationStatus.GENERATING:
        return "skipped"
    try:
        questions, error = build_questions(assessment)
    except Exception:
        logger.exception("Assessment generation crashed")
        _fail(assessment_id, "generation_error")
        return "failed"
    wanted = assessment.question_count
    enough = len(questions) >= max(math.ceil(wanted * settings.ASSESSMENT_MIN_FILL_PERCENT / 100), min(settings.ASSESSMENT_MIN_QUESTIONS, wanted))
    if not enough:
        _fail(assessment_id, error or "too_few_questions")
        return "failed"
    questions = questions[:wanted]
    with transaction.atomic():
        locked = Assessment.objects.select_for_update().get(pk=assessment_id)
        if locked.generation_status != GenerationStatus.GENERATING or locked.deleted_at:
            return "skipped"
        AssessmentQuestion.objects.bulk_create(
            AssessmentQuestion(assessment=locked, position=i, **q) for i, q in enumerate(questions, start=1)
        )
        locked.generation_status = GenerationStatus.READY
        locked.generation_error = ""
        locked.generated_at = timezone.now()
        locked.save(update_fields=["generation_status", "generation_error", "generated_at"])
    return "ready"


def fail_stale(now=None):
    """Mark tests whose writing never finished as failed so the candidate can retry; returns how many."""
    now = now or timezone.now()
    cutoff = now - timedelta(minutes=settings.ASSESSMENT_STALE_MINUTES)
    return Assessment.objects.filter(generation_status=GenerationStatus.GENERATING, generation_started_at__lt=cutoff).update(
        generation_status=GenerationStatus.FAILED, generation_error="generation_timeout"
    )
