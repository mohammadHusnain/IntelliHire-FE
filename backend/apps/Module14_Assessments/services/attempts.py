"""The assessment management, timer and submission engine.

The server owns the clock: the deadline is fixed when an attempt starts, an answer saved after it (plus a few seconds of
network allowance) is refused, and a sitting whose time has run out is closed and scored by whoever looks at it first
(the candidate's next request or the periodic sweep), so a closed browser tab can never keep a test open.
"""
import logging
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Max
from django.utils import timezone
from rest_framework import serializers

from apps.common.errors import ApiError, violated_constraint

from ..models import (
    OPTIONS_PER_QUESTION,
    Assessment,
    AssessmentAttempt,
    AssessmentQuestion,
    AttemptAnswer,
    AttemptStatus,
    GenerationStatus,
    InsightsStatus,
)
from . import scoring

logger = logging.getLogger(__name__)

OPEN_ATTEMPT = "attempt_one_open_per_assessment"


def grace():
    return timedelta(seconds=settings.ASSESSMENT_SUBMIT_GRACE_SECONDS)


def is_expired(attempt, now):
    """True once the time is up and the network allowance has passed."""
    return attempt.status == AttemptStatus.IN_PROGRESS and now > attempt.deadline + grace()


def remaining_seconds(attempt, now):
    if attempt.status != AttemptStatus.IN_PROGRESS:
        return 0
    return max(0, int((attempt.deadline - now).total_seconds()))


def _locked(attempt_id):
    return AssessmentAttempt.objects.select_for_update().select_related("assessment").get(pk=attempt_id)


def _dispatch_insights(attempt_id):
    from ..tasks import generate_insights

    def send():
        try:
            generate_insights.delay(str(attempt_id))
        except Exception:  # a dead broker only delays the words; the sweep fails a stuck run so it can be retried
            logger.exception("Could not queue the assessment insights")

    transaction.on_commit(send)


def dispatch_generation(assessment_id):
    from ..tasks import generate_questions

    def send():
        try:
            generate_questions.delay(str(assessment_id))
        except Exception:  # the sweep marks a test that never started as failed, and the candidate can retry
            logger.exception("Could not queue the assessment generation")

    transaction.on_commit(send)


def _close(attempt, *, submitted_at, auto):
    """Score a locked, open attempt and freeze the result. The caller holds the row lock."""
    questions = list(attempt.assessment.questions.all())
    selected = {a.question_id: a.selected_index for a in attempt.answers.all()}
    result = scoring.score(questions, selected)
    end = min(submitted_at, attempt.deadline)
    attempt.status = AttemptStatus.SUBMITTED
    attempt.submitted_at = submitted_at
    attempt.auto_submitted = auto
    attempt.total_questions = result["total"]
    attempt.correct_count = result["correct"]
    attempt.incorrect_count = result["incorrect"]
    attempt.unanswered_count = result["unanswered"]
    attempt.percentage = result["percentage"]
    attempt.skill_breakdown = result["skill_breakdown"]
    attempt.time_taken_seconds = max(0, int((end - attempt.started_at).total_seconds()))
    attempt.insights_status = InsightsStatus.GENERATING if result["total"] else InsightsStatus.NONE
    attempt.insights_started_at = timezone.now() if result["total"] else None
    attempt.save()
    if result["total"]:
        _dispatch_insights(attempt.pk)
    return attempt


def start(assessment, now=None):
    """Begin a sitting (or return the one already open): the timer starts now. Returns (attempt, created)."""
    now = now or timezone.now()
    with transaction.atomic():
        assessment = Assessment.objects.select_for_update().get(pk=assessment.pk)
        if assessment.deleted_at or assessment.generation_status != GenerationStatus.READY:
            raise ApiError("This assessment is not ready yet.", "assessment_not_ready", 409)
        open_ = assessment.attempts.select_for_update().filter(status=AttemptStatus.IN_PROGRESS).first()
        if open_ is not None:
            if now <= open_.deadline + grace():
                return open_, False
            open_.assessment = assessment
            _close(open_, submitted_at=open_.deadline, auto=True)  # the previous sitting ran out unseen: close it, then begin a new one
        number = (assessment.attempts.aggregate(top=Max("number"))["top"] or 0) + 1
        try:
            with transaction.atomic():
                attempt = AssessmentAttempt.objects.create(
                    assessment=assessment, number=number, started_at=now, deadline=now + timedelta(minutes=assessment.duration_minutes)
                )
        except IntegrityError as exc:
            if violated_constraint(exc) == OPEN_ATTEMPT:
                raise ApiError("A sitting is already open for this assessment.", "attempt_in_progress", 409) from exc
            raise
    return attempt, True


def _apply(attempt, items):
    """Store the picked options. `items` are {question_id, selected_index} dicts (None clears an answer)."""
    ids = {item["question_id"] for item in items}
    valid = set(AssessmentQuestion.objects.filter(assessment_id=attempt.assessment_id, pk__in=ids).values_list("pk", flat=True))
    unknown = ids - valid
    if unknown:
        raise serializers.ValidationError({"answers": ["Some answers are for questions that are not in this assessment."]})
    latest = {}
    for item in items:  # the last entry for a question wins
        index = item.get("selected_index")
        if index is not None and not 0 <= index < OPTIONS_PER_QUESTION:
            raise serializers.ValidationError({"answers": [f"Choose an option from 0 to {OPTIONS_PER_QUESTION - 1}."]})
        latest[item["question_id"]] = index
    AttemptAnswer.objects.bulk_create(
        [AttemptAnswer(attempt=attempt, question_id=qid, selected_index=index) for qid, index in latest.items()],
        update_conflicts=True, unique_fields=["attempt", "question"], update_fields=["selected_index", "answered_at"],
    )  # fmt: skip


def save_answers(attempt_id, items, now=None):
    """Save picked options while the sitting is open. Raises ApiError 409 `attempt_closed` once it is over."""
    now = now or timezone.now()
    closed = False
    with transaction.atomic():
        attempt = _locked(attempt_id)
        if attempt.status == AttemptStatus.SUBMITTED:
            closed = True
        elif now > attempt.deadline + grace():
            _close(attempt, submitted_at=attempt.deadline, auto=True)
            closed = True
        else:
            _apply(attempt, items)
    if closed:
        raise ApiError("This attempt is already finished.", "attempt_closed", 409)
    return attempt


def submit(attempt_id, items=None, now=None):
    """Finish the sitting and score it. Safe to repeat: a submitted attempt is returned as it is.

    Answers sent with the submit are kept if they arrive inside the allowance; past the deadline the sitting closes
    as `auto_submitted` with the answers saved so far.
    """
    now = now or timezone.now()
    with transaction.atomic():
        attempt = _locked(attempt_id)
        if attempt.status == AttemptStatus.SUBMITTED:
            return attempt
        if items and now <= attempt.deadline + grace():
            _apply(attempt, items)
        expired = now > attempt.deadline
        return _close(attempt, submitted_at=attempt.deadline if expired else now, auto=expired)


def settle(attempt_id, now=None):
    """Close the sitting if its time is up (what a candidate sees when they come back late). Returns the fresh row."""
    now = now or timezone.now()
    with transaction.atomic():
        attempt = _locked(attempt_id)
        if is_expired(attempt, now):
            _close(attempt, submitted_at=attempt.deadline, auto=True)
        return attempt


def retry_insights(attempt_id):
    """Ask for the words again after a failure. Returns True when a new run was queued."""
    with transaction.atomic():
        attempt = _locked(attempt_id)
        if attempt.status != AttemptStatus.SUBMITTED or attempt.insights_status != InsightsStatus.FAILED or not attempt.total_questions:
            return False
        attempt.insights_status = InsightsStatus.GENERATING
        attempt.insights_started_at = timezone.now()
        attempt.save(update_fields=["insights_status", "insights_started_at"])
        _dispatch_insights(attempt.pk)
    return True


def sweep(now=None):
    """Periodic housekeeping: close sittings whose time ran out, fail stuck AI runs. Returns what it did."""
    from . import generation

    now = now or timezone.now()
    closed = 0
    for attempt_id in list(
        AssessmentAttempt.objects.filter(status=AttemptStatus.IN_PROGRESS, deadline__lt=now - grace()).values_list("pk", flat=True)[:500]
    ):
        with transaction.atomic():
            attempt = _locked(attempt_id)
            if is_expired(attempt, now):
                _close(attempt, submitted_at=attempt.deadline, auto=True)
                closed += 1
    cutoff = now - timedelta(minutes=settings.ASSESSMENT_STALE_MINUTES)
    stuck = AssessmentAttempt.objects.filter(insights_status=InsightsStatus.GENERATING, insights_started_at__lt=cutoff).update(
        insights_status=InsightsStatus.FAILED
    )
    return {"closed": closed, "generation_failed": generation.fail_stale(now), "insights_failed": stuck}
