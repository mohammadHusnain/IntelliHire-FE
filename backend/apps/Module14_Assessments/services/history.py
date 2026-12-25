"""What a candidate sees: their assessments, a sitting in progress, the report and the progress across attempts.

Two separate shapes on purpose. `attempt_payload` is for a sitting that is still open and never contains the answer key
or the explanations; `report` is only built for a submitted attempt. There is no code path that can mix them.
"""
from decimal import Decimal

from django.conf import settings
from django.db.models import Prefetch
from django.utils import timezone

from ..models import Assessment, AssessmentAttempt, AttemptStatus, GenerationStatus
from . import attempts as attempt_service
from . import scoring

OVER_TIME_LIMIT = 50
SKILL_POINTS = 10


def mine(user):
    """The caller's own, not deleted, assessments."""
    return Assessment.objects.filter(owner=user, deleted_at__isnull=True)


def with_attempts(queryset):
    return queryset.prefetch_related(
        Prefetch("attempts", queryset=AssessmentAttempt.objects.order_by("number"), to_attr="all_attempts"),
    )


def _submitted(assessment):
    return [a for a in getattr(assessment, "all_attempts", None) or assessment.attempts.order_by("number") if a.status == AttemptStatus.SUBMITTED]


def _open(assessment):
    return next((a for a in getattr(assessment, "all_attempts", None) or assessment.attempts.all() if a.status == AttemptStatus.IN_PROGRESS), None)


def _score(value):
    return None if value is None else float(value)


def status_of(assessment):
    """not_ready, not_started, in_progress or completed: the one word the history list shows."""
    if assessment.generation_status != GenerationStatus.READY:
        return assessment.generation_status
    if _open(assessment):
        return "in_progress"
    return "completed" if _submitted(assessment) else "not_started"


def row(assessment):
    done = _submitted(assessment)
    scores = [float(a.percentage) for a in done if a.percentage is not None]
    return {
        "id": assessment.id, "title": assessment.title, "job_role": assessment.job_role, "skills": assessment.skills,
        "difficulty": assessment.difficulty, "question_count": assessment.question_count, "duration_minutes": assessment.duration_minutes,
        "created_at": assessment.created_at, "generation_status": assessment.generation_status, "generation_error": assessment.generation_error,
        "status": status_of(assessment), "attempts_count": len(done), "latest_score": scores[-1] if scores else None,
        "best_score": max(scores) if scores else None, "last_attempt_id": done[-1].id if done else None,
        "open_attempt_id": getattr(_open(assessment), "id", None),
    }  # fmt: skip


def attempt_row(attempt, title=None):
    """One sitting in a list: enough to compare attempts (the full breakdown rides along)."""
    return {
        "id": attempt.id, "assessment_id": attempt.assessment_id, "assessment_title": title if title is not None else attempt.assessment.title,
        "number": attempt.number, "status": attempt.status,
        "started_at": attempt.started_at, "submitted_at": attempt.submitted_at, "auto_submitted": attempt.auto_submitted,
        "total_questions": attempt.total_questions, "correct_count": attempt.correct_count, "percentage": _score(attempt.percentage),
        "time_taken_seconds": attempt.time_taken_seconds, "skill_breakdown": attempt.skill_breakdown,
    }  # fmt: skip


def detail(assessment):
    """The configuration, the state of the test and every sitting so far. No questions: they are only sent inside a sitting."""
    data = row(assessment)
    data.update(
        job_description=assessment.job_description, instructions=assessment.instructions, generated_at=assessment.generated_at,
        generated_questions=assessment.questions.count() if assessment.generation_status == GenerationStatus.READY else 0,
        attempts=[attempt_row(a, assessment.title) for a in reversed(_submitted(assessment))],
    )  # fmt: skip
    return data


def public_question(question):
    return {"id": question.id, "position": question.position, "text": question.text, "options": question.options, "topic": question.topic, "difficulty": question.difficulty}


def attempt_payload(attempt, now=None):
    """A sitting for the test screen. By design this holds no `correct_index` and no explanation."""
    now = now or timezone.now()
    open_ = attempt.status == AttemptStatus.IN_PROGRESS
    questions = list(attempt.assessment.questions.all()) if open_ else []
    answers = {str(a.question_id): a.selected_index for a in attempt.answers.all()} if open_ else {}
    return {
        "id": attempt.id, "assessment_id": attempt.assessment_id, "title": attempt.assessment.title, "number": attempt.number,
        "status": attempt.status, "started_at": attempt.started_at, "deadline": attempt.deadline, "server_time": now,
        "remaining_seconds": attempt_service.remaining_seconds(attempt, now), "duration_minutes": attempt.assessment.duration_minutes,
        "total_questions": len(questions) if open_ else attempt.total_questions,
        "questions": [public_question(q) for q in questions], "answers": answers,
    }  # fmt: skip


def _previous(attempt):
    return (
        AssessmentAttempt.objects.filter(assessment_id=attempt.assessment_id, status=AttemptStatus.SUBMITTED, number__lt=attempt.number)
        .order_by("-number").first()
    )  # fmt: skip


def _with_change(breakdown, previous):
    """Each skill with how many points it moved against the sitting before (None when it was not tested then)."""
    before = {s["skill"].casefold(): s["percentage"] for s in (previous.skill_breakdown if previous else [])}
    return [{**s, "change": round(s["percentage"] - before[s["skill"].casefold()], 2) if s["skill"].casefold() in before else None} for s in breakdown]


def report(attempt):
    """The full report of a submitted attempt: summary, every question with the key and the explanation, skills, insights."""
    assessment = attempt.assessment
    selected = {a.question_id: a.selected_index for a in attempt.answers.all()}
    review = []
    for question in assessment.questions.all():
        choice = selected.get(question.id)
        result = "unanswered" if choice is None else "correct" if choice == question.correct_index else "incorrect"
        review.append({
            "id": question.id, "position": question.position, "text": question.text, "options": question.options, "topic": question.topic,
            "difficulty": question.difficulty, "selected_index": choice, "correct_index": question.correct_index, "result": result,
            "explanation": question.explanation,
        })  # fmt: skip
    previous = _previous(attempt)
    suggested = scoring.next_difficulty(assessment.difficulty, attempt.percentage or 0)
    return {
        "id": attempt.id, "assessment_id": assessment.id, "title": assessment.title, "job_role": assessment.job_role,
        "skills": assessment.skills, "difficulty": assessment.difficulty, "number": attempt.number,
        "started_at": attempt.started_at, "submitted_at": attempt.submitted_at, "auto_submitted": attempt.auto_submitted,
        "duration_minutes": assessment.duration_minutes, "time_taken_seconds": attempt.time_taken_seconds,
        "summary": {
            "total_questions": attempt.total_questions, "correct": attempt.correct_count, "incorrect": attempt.incorrect_count,
            "unanswered": attempt.unanswered_count, "marks": attempt.correct_count, "percentage": _score(attempt.percentage),
        },
        "previous_attempt": {"id": previous.id, "number": previous.number, "percentage": _score(previous.percentage),
                             "change": round(float((attempt.percentage or Decimal(0)) - (previous.percentage or Decimal(0))), 2)} if previous else None,
        "skill_breakdown": _with_change(attempt.skill_breakdown, previous),
        "skill_levels": scoring.skill_levels(attempt.skill_breakdown),
        "insights_status": attempt.insights_status, "insights": attempt.insights or None,
        "next_difficulty": suggested, "next_difficulty_reason": scoring.next_difficulty_reason(assessment.difficulty, attempt.percentage or 0, suggested),
        "questions": review,
    }  # fmt: skip


def _trend(scores):
    """improving, flat or declining: the last 3 scores against the (up to) 3 before them; None below 4 scores."""
    if len(scores) < 4:
        return None
    last, before = scores[-3:], scores[-6:-3]
    gap = sum(last) / len(last) - sum(before) / len(before)
    threshold = settings.ASSESSMENT_TREND_THRESHOLD
    return "improving" if gap > threshold else "declining" if gap < -threshold else "flat"


def progress(user):
    """Performance over time across every submitted attempt, computed in code (never by a model)."""
    done = list(
        AssessmentAttempt.objects.filter(assessment__owner=user, assessment__deleted_at__isnull=True, status=AttemptStatus.SUBMITTED, total_questions__gt=0)
        .select_related("assessment").order_by("submitted_at", "id")
    )  # fmt: skip
    if not done:
        return {"attempts": 0, "scores_over_time": [], "best_score": None, "latest_score": None, "average_score": None, "trend": None, "skills": []}
    scores = [float(a.percentage) for a in done]
    per_skill = {}
    for attempt in done:
        for item in attempt.skill_breakdown:
            per_skill.setdefault(item["skill"].casefold(), {"skill": item["skill"], "points": []})["points"].append(item["percentage"])
    skills = []
    for entry in per_skill.values():
        points = entry["points"][-SKILL_POINTS:]
        skills.append({
            "skill": entry["skill"], "attempts": len(entry["points"]), "average": round(sum(entry["points"]) / len(entry["points"]), 2),
            "latest": points[-1], "previous": points[-2] if len(points) > 1 else None,
            "change": round(points[-1] - points[-2], 2) if len(points) > 1 else None, "history": points,
        })  # fmt: skip
    skills.sort(key=lambda s: (s["average"], s["skill"].casefold()))  # weakest first
    return {
        "attempts": len(done),
        "scores_over_time": [
            {"id": a.id, "assessment_id": a.assessment_id, "title": a.assessment.title, "date": a.submitted_at, "score": float(a.percentage)}
            for a in done[-OVER_TIME_LIMIT:]
        ],
        "best_score": max(scores), "latest_score": scores[-1], "average_score": round(sum(scores) / len(scores), 2), "trend": _trend(scores),
        "skills": skills,
    }  # fmt: skip
