"""The AI review of how a candidate solved the challenge: plain words about a result that code has already graded.

The model is given the test results (produced by running the code), the candidate's code and the reference solution, and
writes feedback on approach, complexity, quality and alternatives. It cannot change a score, and the report is complete
without it: if the call fails the numbers stay, the status says so, and the candidate can ask again.
"""
import json
import logging

from apps.Module5_Foundation.ai import llm
from apps.Module5_Foundation.ai.errors import AIError
from apps.Module5_Foundation.ai.prompts import wrap_untrusted

from .. import languages
from ..models import AttemptStatus, CodingAttempt, GradingStatus, InsightsStatus

logger = logging.getLogger(__name__)

CODE_CHARS = 6000
STATEMENT_CHARS = 1500
VISIBLE_DETAIL = 3


def facts(attempt):
    """Everything the model is told. Nothing about who the candidate is, and no hidden test inputs."""
    challenge = attempt.challenge
    tests = {str(t.pk): t for t in challenge.tests.all()}
    visible = []
    for result in attempt.results:
        test = tests.get(result["test_id"])
        if test is not None and test.is_visible and result["status"] != "passed" and len(visible) < VISIBLE_DETAIL:
            visible.append(
                {
                    "input": test.input[:400], "expected": test.expected_output[:400], "printed": result["actual"][:400],
                    "problem": result["status"], "error": result["error"][:400],
                }  # fmt: skip
            )
    hidden = [r["status"] for r in attempt.results if not r["visible"]]
    return {
        "language": languages.get(challenge.language).label, "difficulty": challenge.difficulty, "kind": challenge.kind,
        "problem_title": challenge.title, "problem": challenge.statement[:STATEMENT_CHARS],
        "reference_solution": challenge.reference_solution[:CODE_CHARS],
        "tests_total": attempt.tests_total, "tests_passed": attempt.tests_passed, "percentage": float(attempt.percentage or 0),
        "visible_tests_not_passed": visible, "hidden_tests": {"total": len(hidden), "passed": hidden.count("passed"), "statuses": sorted(set(hidden))},
        "compile_error": attempt.compile_error[:600], "performance": attempt.performance, "runs_before_submitting": attempt.runs_count,
        "ran_out_of_time": attempt.auto_submitted, "minutes_allowed": challenge.duration_minutes, "seconds_taken": attempt.time_taken_seconds,
        "candidate_code": wrap_untrusted("candidate_code", attempt.code[:CODE_CHARS] or "(nothing was written)"),
    }  # fmt: skip


def _mark(attempt_id, **values):
    return CodingAttempt.objects.filter(pk=attempt_id, insights_status=InsightsStatus.GENERATING).update(**values)


def generate(attempt_id):
    """The background job: write the feedback of one graded attempt. Safe to run twice."""
    attempt = CodingAttempt.objects.select_related("challenge").filter(pk=attempt_id).first()
    if (
        attempt is None or attempt.status != AttemptStatus.SUBMITTED or attempt.grading_status != GradingStatus.GRADED
        or attempt.insights_status != InsightsStatus.GENERATING
    ):  # fmt: skip
        return "skipped"
    try:
        data = llm.generate_json(
            "coding_insights", {"facts": wrap_untrusted("facts", json.dumps(facts(attempt), ensure_ascii=False))},
            related=attempt, feature="coding_insights",
        )  # fmt: skip
    except AIError as exc:
        logger.warning("Coding insights failed: %s", type(exc).__name__)
        _mark(attempt_id, insights_status=InsightsStatus.FAILED)
        return "failed"
    except Exception:
        logger.exception("Coding insights crashed")
        _mark(attempt_id, insights_status=InsightsStatus.FAILED)
        return "failed"
    return "ready" if _mark(attempt_id, insights=data, insights_status=InsightsStatus.READY) else "skipped"
