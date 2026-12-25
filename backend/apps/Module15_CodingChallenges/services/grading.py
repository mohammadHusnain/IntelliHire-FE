"""Grading a submitted sitting: run the frozen code against every test and freeze the result.

Pure arithmetic over what the tests did: the score is the share of tests passed, nothing a model says can move it. A
candidate sees full detail only for the visible tests; for hidden tests the stored result keeps the verdict and the time,
never the input, the expected output or what the program printed.
"""
import logging

from django.db import transaction

from ..execution.base import ExecutionUnavailable
from ..models import AttemptStatus, CodingAttempt, GradingStatus, InsightsStatus
from . import compare, dispatch, running

logger = logging.getLogger(__name__)

ACTUAL_CHARS = 2000
ERROR_CHARS = 1500


def _cut(text, limit):
    text = text or ""
    return text if len(text) <= limit else text[:limit] + "\n... cut"


def _freeze(attempt_id, **values):
    """Write the result if the attempt is still waiting for it. Returns True if it was written."""
    with transaction.atomic():
        attempt = CodingAttempt.objects.select_for_update().filter(pk=attempt_id, grading_status=GradingStatus.GRADING).first()
        if attempt is None:
            return False
        for name, value in values.items():
            setattr(attempt, name, value)
        if attempt.grading_status == GradingStatus.GRADED:
            attempt.insights_status = InsightsStatus.GENERATING
            attempt.insights_started_at = attempt.insights_started_at or attempt.submitted_at
        attempt.save()
        if attempt.grading_status == GradingStatus.GRADED:
            dispatch.insights(attempt.pk)
        return True


def _fail(attempt_id, code):
    _freeze(attempt_id, grading_status=GradingStatus.FAILED, grading_error=code)


def _stored(result, test):
    """What is kept of one test run. Hidden tests keep no output at all."""
    visible = test.is_visible
    return {
        "test_id": result["test_id"], "position": test.position, "visible": visible, "status": result["status"], "time_ms": result["time_ms"],
        "memory_kb": result["memory_kb"], "actual": _cut(result["actual"], ACTUAL_CHARS) if visible else "",
        "error": _cut(result["error"], ERROR_CHARS) if visible else "",
    }  # fmt: skip


def grade(attempt_id):
    """The background job: run every test on the submitted code. Safe to run twice."""
    attempt = CodingAttempt.objects.select_related("challenge").filter(pk=attempt_id).first()
    if attempt is None or attempt.status != AttemptStatus.SUBMITTED or attempt.grading_status != GradingStatus.GRADING:
        return "skipped"
    challenge = attempt.challenge
    tests = list(challenge.tests.all())
    try:
        if attempt.code.strip():
            results = running.run_cases(challenge, attempt.code, tests)
        else:  # nothing was written: nothing to run
            results = [{"test_id": str(t.pk), "status": "failed", "time_ms": 0, "memory_kb": None, "actual": "", "error": ""} for t in tests]
    except ExecutionUnavailable as exc:
        logger.warning("Grading could not run the code: %s", exc.code)
        _fail(attempt_id, exc.code)
        return "failed"
    except Exception:
        logger.exception("Grading crashed")
        _fail(attempt_id, "grading_error")
        return "failed"
    by_id = {str(t.pk): t for t in tests}
    stored = [_stored(r, by_id[r["test_id"]]) for r in results]
    passed = sum(1 for r in stored if r["status"] == "passed")
    compile_error = next((r["error"] for r in results if r["status"] == "compile_error"), "")
    written = _freeze(
        attempt_id, grading_status=GradingStatus.GRADED, grading_error="", tests_total=len(stored), tests_passed=passed,
        percentage=compare.percent(passed, len(stored)), results=stored, compile_error=_cut(compile_error, ERROR_CHARS),
        performance=running.performance(results),
    )  # fmt: skip
    return "graded" if written else "skipped"
