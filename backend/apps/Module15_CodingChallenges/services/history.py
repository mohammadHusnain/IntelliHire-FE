"""What a candidate sees: their challenges, a sitting in progress, the report and the progress across sittings.

Two separate shapes on purpose. `attempt_payload` is for a sitting that is still open: the problem and the *visible*
tests only, never the hidden tests, the reference solution or any grading detail. `report` is only built for a submitted
attempt and shows hidden tests as verdicts without their data. There is no code path that mixes them.
"""
from decimal import Decimal

from django.conf import settings
from django.db.models import Prefetch
from django.utils import timezone

from .. import languages
from ..models import AttemptStatus, CodingAttempt, CodingChallenge, GenerationStatus, GradingStatus
from . import attempts as attempt_service

OVER_TIME_LIMIT = 50
UP_AT = 80
DOWN_BELOW = 40
ORDER = ["beginner", "intermediate", "advanced"]


def mine(user):
    return CodingChallenge.objects.filter(owner=user, deleted_at__isnull=True)


def with_attempts(queryset):
    return queryset.prefetch_related(Prefetch("attempts", queryset=CodingAttempt.objects.order_by("number"), to_attr="all_attempts"))


def _all(challenge):
    return getattr(challenge, "all_attempts", None) or list(challenge.attempts.order_by("number"))


def _submitted(challenge):
    return [a for a in _all(challenge) if a.status == AttemptStatus.SUBMITTED]


def _open(challenge):
    return next((a for a in _all(challenge) if a.status == AttemptStatus.IN_PROGRESS), None)


def _score(value):
    return None if value is None else float(value)


def _graded(challenge):
    return [a for a in _submitted(challenge) if a.grading_status == GradingStatus.GRADED]


def status_of(challenge):
    """generating, failed, not_started, in_progress or completed: the one word the history list shows."""
    if challenge.generation_status != GenerationStatus.READY:
        return challenge.generation_status
    if _open(challenge):
        return "in_progress"
    return "completed" if _submitted(challenge) else "not_started"


def row(challenge):
    graded = _graded(challenge)
    scores = [float(a.percentage) for a in graded if a.percentage is not None]
    return {
        "id": challenge.id, "title": challenge.title, "language": challenge.language, "difficulty": challenge.difficulty, "kind": challenge.kind,
        "topic": challenge.topic, "duration_minutes": challenge.duration_minutes, "created_at": challenge.created_at,
        "generation_status": challenge.generation_status, "generation_error": challenge.generation_error, "status": status_of(challenge),
        "attempts_count": len(_submitted(challenge)), "latest_score": scores[-1] if scores else None, "best_score": max(scores) if scores else None,
        "last_attempt_id": _submitted(challenge)[-1].id if _submitted(challenge) else None, "open_attempt_id": getattr(_open(challenge), "id", None),
    }  # fmt: skip


def attempt_row(attempt, challenge=None):
    """One sitting in a list: enough to compare sittings."""
    challenge = challenge or attempt.challenge
    return {
        "id": attempt.id, "challenge_id": attempt.challenge_id, "title": challenge.title, "language": challenge.language,
        "difficulty": challenge.difficulty, "kind": challenge.kind, "number": attempt.number, "status": attempt.status,
        "started_at": attempt.started_at, "submitted_at": attempt.submitted_at, "auto_submitted": attempt.auto_submitted,
        "grading_status": attempt.grading_status, "tests_total": attempt.tests_total, "tests_passed": attempt.tests_passed,
        "percentage": _score(attempt.percentage), "time_taken_seconds": attempt.time_taken_seconds, "runs_count": attempt.runs_count,
        "performance_rating": (attempt.performance or {}).get("rating"),
    }  # fmt: skip


def detail(challenge):
    """The configuration, the state of the problem and every finished sitting. No problem text: it is only sent inside a sitting."""
    data = row(challenge)
    data.update(
        notes=challenge.notes, generated_at=challenge.generated_at,
        tests_count=challenge.tests.count() if challenge.generation_status == GenerationStatus.READY else 0,
        attempts=[attempt_row(a, challenge) for a in reversed(_submitted(challenge))],
    )  # fmt: skip
    return data


def _problem(challenge):
    """The problem as the candidate may read it: the statement and the visible tests, never the hidden tests."""
    tests = list(challenge.tests.all())
    return {
        "title": challenge.title, "language": challenge.language, "editor": languages.get(challenge.language).editor, "difficulty": challenge.difficulty,
        "kind": challenge.kind, "statement": challenge.statement, "input_format": challenge.input_format, "output_format": challenge.output_format,
        "constraints": challenge.constraints, "sql_schema": challenge.sql_schema, "order_matters": challenge.order_matters,
        "visible_tests": [{"id": t.id, "position": t.position, "input": t.input, "expected_output": t.expected_output, "note": t.note} for t in tests if t.is_visible],
        "hidden_tests_count": sum(1 for t in tests if not t.is_visible),
    }  # fmt: skip


def attempt_payload(attempt, now=None):
    """A sitting for the editor screen. By design this holds no hidden test and no reference solution."""
    now = now or timezone.now()
    challenge = attempt.challenge
    data = {
        "id": attempt.id, "challenge_id": challenge.id, "number": attempt.number, "status": attempt.status, "started_at": attempt.started_at,
        "deadline": attempt.deadline, "server_time": now, "remaining_seconds": attempt_service.remaining_seconds(attempt, now),
        "duration_minutes": challenge.duration_minutes, "code": attempt.code, "runs_count": attempt.runs_count,
        "runs_left": max(0, settings.CODING_MAX_RUNS - attempt.runs_count), "grading_status": attempt.grading_status,
        "problem": _problem(challenge) if attempt.status == AttemptStatus.IN_PROGRESS else None,
    }  # fmt: skip
    return data


def _previous(attempt):
    return (
        CodingAttempt.objects.filter(challenge_id=attempt.challenge_id, status=AttemptStatus.SUBMITTED, grading_status=GradingStatus.GRADED, number__lt=attempt.number)
        .order_by("-number").first()
    )  # fmt: skip


def next_difficulty(current, percentage):
    """One level up from 80%, one level down below 40%, otherwise the same level. Decided in code."""
    index = ORDER.index(current)
    if percentage >= UP_AT:
        return ORDER[min(index + 1, len(ORDER) - 1)]
    if percentage < DOWN_BELOW:
        return ORDER[max(index - 1, 0)]
    return current


def next_difficulty_reason(current, percentage, suggested):
    if suggested != current:
        word = "harder" if ORDER.index(suggested) > ORDER.index(current) else "easier"
        return f"You passed {percentage:g}% of the tests, so a {word} ({suggested}) challenge is the next step."
    if percentage >= UP_AT:
        return f"You passed {percentage:g}% of the tests; {current} is the hardest level, so keep practising it."
    if percentage < DOWN_BELOW:
        return f"You passed {percentage:g}% of the tests; {current} is the easiest level, so keep practising it."
    return f"You passed {percentage:g}% of the tests: another {current} challenge is the right next step."


def _test_view(stored, tests):
    """One test in a report: everything for a visible test, only the verdict for a hidden one."""
    test = tests.get(stored["test_id"])
    base = {"id": stored["test_id"], "position": stored["position"], "visible": stored["visible"], "status": stored["status"], "time_ms": stored["time_ms"], "memory_kb": stored["memory_kb"]}
    if stored["visible"] and test is not None:
        base.update(input=test.input, expected_output=test.expected_output, actual_output=stored["actual"], error=stored["error"], note=test.note)
    return base


def report(attempt):
    """The report of a submitted attempt: the verdicts, the code, the performance and the AI review."""
    challenge = attempt.challenge
    graded = attempt.grading_status == GradingStatus.GRADED
    tests = {str(t.pk): t for t in challenge.tests.all()}
    previous = _previous(attempt) if graded else None
    percentage = attempt.percentage if attempt.percentage is not None else Decimal(0)
    suggested = next_difficulty(challenge.difficulty, float(percentage))
    return {
        "id": attempt.id, "challenge_id": challenge.id, "number": attempt.number, "title": challenge.title, "language": challenge.language,
        "editor": languages.get(challenge.language).editor, "difficulty": challenge.difficulty, "kind": challenge.kind,
        "statement": challenge.statement, "input_format": challenge.input_format, "output_format": challenge.output_format,
        "constraints": challenge.constraints, "sql_schema": challenge.sql_schema,
        "started_at": attempt.started_at, "submitted_at": attempt.submitted_at, "auto_submitted": attempt.auto_submitted,
        "duration_minutes": challenge.duration_minutes, "time_taken_seconds": attempt.time_taken_seconds,
        "grading_status": attempt.grading_status, "grading_error": attempt.grading_error, "code": attempt.code,
        "summary": {
            "tests_total": attempt.tests_total, "tests_passed": attempt.tests_passed, "tests_failed": attempt.tests_total - attempt.tests_passed,
            "percentage": _score(attempt.percentage), "visible_passed": sum(1 for r in attempt.results if r["visible"] and r["status"] == "passed"),
            "visible_total": sum(1 for r in attempt.results if r["visible"]), "hidden_passed": sum(1 for r in attempt.results if not r["visible"] and r["status"] == "passed"),
            "hidden_total": sum(1 for r in attempt.results if not r["visible"]),
        } if graded else None,  # fmt: skip
        "tests": [_test_view(r, tests) for r in attempt.results] if graded else [],
        "compile_error": attempt.compile_error, "performance": attempt.performance or None, "runs_count": attempt.runs_count,
        "runs": [
            {"at": r.created_at, "kind": r.kind, "passed": r.passed, "total": r.total, "outcome": r.outcome} for r in attempt.runs.all()
        ],  # fmt: skip
        "previous_attempt": (
            {"id": previous.id, "number": previous.number, "percentage": _score(previous.percentage), "change": round(float(percentage - (previous.percentage or Decimal(0))), 2)}
            if previous else None
        ),  # fmt: skip
        "insights_status": attempt.insights_status, "insights": attempt.insights or None,
        "next_difficulty": suggested if graded else None,
        "next_difficulty_reason": next_difficulty_reason(challenge.difficulty, float(percentage), suggested) if graded else "",
    }  # fmt: skip


def _trend(scores):
    if len(scores) < 4:
        return None
    last, before = scores[-3:], scores[-6:-3]
    gap = sum(last) / len(last) - sum(before) / len(before)
    threshold = settings.CODING_TREND_THRESHOLD
    return "improving" if gap > threshold else "declining" if gap < -threshold else "flat"


def progress(user):
    """Performance over time across every graded sitting, computed in code."""
    done = list(
        CodingAttempt.objects.filter(challenge__owner=user, challenge__deleted_at__isnull=True, status=AttemptStatus.SUBMITTED, grading_status=GradingStatus.GRADED)
        .select_related("challenge").order_by("submitted_at", "id")
    )  # fmt: skip
    if not done:
        return {"attempts": 0, "scores_over_time": [], "best_score": None, "latest_score": None, "average_score": None, "trend": None, "languages": []}
    scores = [float(a.percentage) for a in done]
    per_language = {}
    for attempt in done:
        entry = per_language.setdefault(attempt.challenge.language, [])
        entry.append(float(attempt.percentage))
    return {
        "attempts": len(done),
        "scores_over_time": [
            {"id": a.id, "challenge_id": a.challenge_id, "title": a.challenge.title, "language": a.challenge.language, "date": a.submitted_at, "score": float(a.percentage)}
            for a in done[-OVER_TIME_LIMIT:]
        ],
        "best_score": max(scores), "latest_score": scores[-1], "average_score": round(sum(scores) / len(scores), 2), "trend": _trend(scores),
        "languages": sorted(
            [{"language": lang, "attempts": len(v), "average": round(sum(v) / len(v), 2), "best": max(v), "latest": v[-1]} for lang, v in per_language.items()],
            key=lambda item: (-item["attempts"], item["language"]),
        ),
    }  # fmt: skip
