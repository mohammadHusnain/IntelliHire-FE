"""The sitting: start, save, run, submit, and the timer.

The server owns the clock. The deadline is fixed when a sitting starts; code saved or submitted up to a few seconds after
it still counts (network allowance), anything later is refused, and a sitting whose time has run out is closed by whoever
looks at it first (the candidate's next request or the periodic sweep), with the code saved so far, so a closed browser
tab can never keep a challenge open. Closing only freezes the code and queues the grading; the tests run in a background
job (services.grading).
"""
import logging
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import F, Max
from django.utils import timezone

from apps.common.errors import ApiError, violated_constraint

from ..execution.base import ExecutionUnavailable
from ..models import (
    AttemptStatus,
    CodingAttempt,
    CodingChallenge,
    CodingRun,
    GenerationStatus,
    GradingStatus,
    InsightsStatus,
    RunKind,
)
from . import dispatch, running

logger = logging.getLogger(__name__)

OPEN_ATTEMPT = "codingattempt_one_open_per_challenge"


def grace():
    return timedelta(seconds=settings.CODING_SUBMIT_GRACE_SECONDS)


def is_expired(attempt, now):
    return attempt.status == AttemptStatus.IN_PROGRESS and now > attempt.deadline + grace()


def remaining_seconds(attempt, now):
    if attempt.status != AttemptStatus.IN_PROGRESS:
        return 0
    return max(0, int((attempt.deadline - now).total_seconds()))


def _locked(attempt_id):
    return CodingAttempt.objects.select_for_update().select_related("challenge").get(pk=attempt_id)


def _close(attempt, *, submitted_at, auto):
    """Freeze a locked, open attempt and queue its grading. The caller holds the row lock."""
    end = min(submitted_at, attempt.deadline)
    attempt.status = AttemptStatus.SUBMITTED
    attempt.submitted_at = submitted_at
    attempt.auto_submitted = auto
    attempt.time_taken_seconds = max(0, int((end - attempt.started_at).total_seconds()))
    attempt.grading_status = GradingStatus.GRADING
    attempt.grading_started_at = timezone.now()
    attempt.save()
    dispatch.grading(attempt.pk)
    return attempt


def start(challenge, now=None):
    """Begin a sitting (or return the one already open): the timer starts now. Returns (attempt, created)."""
    now = now or timezone.now()
    with transaction.atomic():
        challenge = CodingChallenge.objects.select_for_update().get(pk=challenge.pk)
        if challenge.deleted_at or challenge.generation_status != GenerationStatus.READY:
            raise ApiError("This challenge is not ready yet.", "challenge_not_ready", 409)
        open_ = challenge.attempts.select_for_update().filter(status=AttemptStatus.IN_PROGRESS).first()
        if open_ is not None:
            if now <= open_.deadline + grace():
                return open_, False
            open_.challenge = challenge
            _close(open_, submitted_at=open_.deadline, auto=True)  # the previous sitting ran out unseen: close it, then begin a new one
        number = (challenge.attempts.aggregate(top=Max("number"))["top"] or 0) + 1
        try:
            with transaction.atomic():
                attempt = CodingAttempt.objects.create(
                    challenge=challenge, number=number, started_at=now, deadline=now + timedelta(minutes=challenge.duration_minutes),
                    code=challenge.starter_code, code_saved_at=now,
                )  # fmt: skip
        except IntegrityError as exc:
            if violated_constraint(exc) == OPEN_ATTEMPT:
                raise ApiError("A sitting is already open for this challenge.", "attempt_in_progress", 409) from exc
            raise
    return attempt, True


def save_code(attempt_id, code, now=None):
    """Save the editor's content while the sitting is open. Raises ApiError 409 `attempt_closed` once it is over."""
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
            attempt.code = code
            attempt.code_saved_at = now
            attempt.save(update_fields=["code", "code_saved_at"])
    if closed:
        raise ApiError("This attempt is already finished.", "attempt_closed", 409)
    return attempt


def _open_for_run(attempt_id, code, now):
    """Check the sitting is open and has runs left, and keep the code. Returns the attempt."""
    closed = False
    with transaction.atomic():
        attempt = _locked(attempt_id)
        if attempt.status == AttemptStatus.SUBMITTED:
            closed = True
        elif now > attempt.deadline + grace():
            _close(attempt, submitted_at=attempt.deadline, auto=True)
            closed = True
        elif attempt.runs_count >= settings.CODING_MAX_RUNS:
            raise ApiError(f"You can run your code {settings.CODING_MAX_RUNS} times in one sitting.", "run_limit", 409)
        else:
            attempt.code = code
            attempt.code_saved_at = now
            attempt.save(update_fields=["code", "code_saved_at"])
    if closed:
        raise ApiError("This attempt is already finished.", "attempt_closed", 409)
    return attempt


def run(attempt_id, code, stdin_text=None, now=None):
    """Run the code on the visible tests (or on the candidate's own input) and report what happened.

    Hidden tests are never run here. The run is counted and recorded; the code is kept as the saved code. Raises
    ApiError 503 when the code cannot be run (the sandbox is down), without using up a run.
    """
    now = now or timezone.now()
    attempt = _open_for_run(attempt_id, code, now)
    challenge = attempt.challenge
    custom = stdin_text is not None
    try:
        if custom:
            result = running.run_custom(challenge, code, stdin_text)
            payload = {"kind": RunKind.CUSTOM.value, "custom": result}
            record = {"kind": RunKind.CUSTOM, "passed": 0, "total": 0, "outcome": {"ok": "passed"}.get(result["status"], result["status"])}
        else:
            visible = list(challenge.tests.filter(is_visible=True))
            results = running.run_cases(challenge, code, visible)
            by_id = {str(t.pk): t for t in visible}
            detailed = [
                {**r, "position": by_id[r["test_id"]].position, "input": by_id[r["test_id"]].input, "expected_output": by_id[r["test_id"]].expected_output}
                for r in results
            ]
            passed = sum(1 for r in results if r["status"] == "passed")
            payload = {"kind": RunKind.TESTS.value, "results": detailed, "passed": passed, "total": len(results), "outcome": running.outcome(results)}
            record = {"kind": RunKind.TESTS, "passed": passed, "total": len(results), "outcome": payload["outcome"]}
    except ExecutionUnavailable as exc:
        raise ApiError("Code cannot be run right now. Try again in a moment.", exc.code, 503) from exc
    CodingRun.objects.create(attempt=attempt, **record)
    CodingAttempt.objects.filter(pk=attempt.pk).update(runs_count=F("runs_count") + 1)
    payload["runs_left"] = max(0, settings.CODING_MAX_RUNS - attempt.runs_count - 1)
    return payload


def submit(attempt_id, code=None, now=None):
    """Finish the sitting and queue the grading. Safe to repeat: a submitted attempt is returned as it is.

    Code sent with the submit is kept if it arrives inside the allowance; past the deadline the sitting closes as
    `auto_submitted` with the code saved so far.
    """
    now = now or timezone.now()
    with transaction.atomic():
        attempt = _locked(attempt_id)
        if attempt.status == AttemptStatus.SUBMITTED:
            return attempt
        if code is not None and now <= attempt.deadline + grace():
            attempt.code = code
            attempt.code_saved_at = now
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


def retry_grading(attempt_id):
    """Run the tests again after a failure. True when a new run was queued."""
    with transaction.atomic():
        attempt = _locked(attempt_id)
        if attempt.status != AttemptStatus.SUBMITTED or attempt.grading_status != GradingStatus.FAILED:
            return False
        attempt.grading_status = GradingStatus.GRADING
        attempt.grading_error = ""
        attempt.grading_started_at = timezone.now()
        attempt.save(update_fields=["grading_status", "grading_error", "grading_started_at"])
        dispatch.grading(attempt.pk)
    return True


def retry_insights(attempt_id):
    """Ask for the feedback again after a failure. True when a new run was queued."""
    with transaction.atomic():
        attempt = _locked(attempt_id)
        if attempt.status != AttemptStatus.SUBMITTED or attempt.insights_status != InsightsStatus.FAILED or attempt.grading_status != GradingStatus.GRADED:
            return False
        attempt.insights_status = InsightsStatus.GENERATING
        attempt.insights_started_at = timezone.now()
        attempt.save(update_fields=["insights_status", "insights_started_at"])
        dispatch.insights(attempt.pk)
    return True


def sweep(now=None):
    """Periodic housekeeping: close sittings whose time ran out, fail stuck jobs. Returns what it did."""
    from . import generation

    now = now or timezone.now()
    closed = 0
    for attempt_id in list(
        CodingAttempt.objects.filter(status=AttemptStatus.IN_PROGRESS, deadline__lt=now - grace()).values_list("pk", flat=True)[:500]
    ):
        with transaction.atomic():
            attempt = _locked(attempt_id)
            if is_expired(attempt, now):
                _close(attempt, submitted_at=attempt.deadline, auto=True)
                closed += 1
    cutoff = now - timedelta(minutes=settings.CODING_STALE_MINUTES)
    grading_failed = CodingAttempt.objects.filter(grading_status=GradingStatus.GRADING, grading_started_at__lt=cutoff).update(
        grading_status=GradingStatus.FAILED, grading_error="grading_timeout"
    )
    insights_failed = CodingAttempt.objects.filter(insights_status=InsightsStatus.GENERATING, insights_started_at__lt=cutoff).update(
        insights_status=InsightsStatus.FAILED
    )
    return {"closed": closed, "generation_failed": generation.fail_stale(now), "grading_failed": grading_failed, "insights_failed": insights_failed}
