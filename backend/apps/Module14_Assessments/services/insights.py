"""The AI performance analysis engine: plain words about a result that code has already scored.

The model is given the numbers and the questions that were missed and writes strengths, weaknesses and advice. It cannot
change a score, and the report is complete without it: if the call fails the numbers stay, the status says so, and the
candidate can ask again.
"""
import json
import logging

from apps.Module5_Foundation.ai import llm
from apps.Module5_Foundation.ai.errors import AIError
from apps.Module5_Foundation.ai.prompts import wrap_untrusted

from ..models import AssessmentAttempt, AttemptStatus, InsightsStatus

logger = logging.getLogger(__name__)

MISSED_LIMIT = 25
TEXT_CHARS = 160


def facts(attempt):
    """Everything the model is told: the result and the missed questions. Nothing about who the candidate is."""
    assessment = attempt.assessment
    selected = {a.question_id: a.selected_index for a in attempt.answers.all()}
    missed = []
    for question in assessment.questions.all():
        choice = selected.get(question.id)
        if choice != question.correct_index and len(missed) < MISSED_LIMIT:
            missed.append(
                {"question": question.text[:TEXT_CHARS], "topic": question.topic, "difficulty": question.difficulty, "answered": choice is not None}
            )
    return {
        "job_role": assessment.job_role, "difficulty": assessment.difficulty, "skills_requested": assessment.skills,
        "total_questions": attempt.total_questions, "correct": attempt.correct_count, "incorrect": attempt.incorrect_count,
        "unanswered": attempt.unanswered_count, "percentage": float(attempt.percentage or 0),
        "ran_out_of_time": attempt.auto_submitted, "skills": attempt.skill_breakdown, "missed_questions": missed,
    }  # fmt: skip


def generate(attempt_id):
    """The background job: write the insights of one submitted attempt. Safe to run twice."""
    attempt = AssessmentAttempt.objects.select_related("assessment").filter(pk=attempt_id).first()
    if attempt is None or attempt.status != AttemptStatus.SUBMITTED or attempt.insights_status != InsightsStatus.GENERATING:
        return "skipped"
    try:
        data = llm.generate_json(
            "assessment_insights", {"facts": wrap_untrusted("facts", json.dumps(facts(attempt), ensure_ascii=False))},
            related=attempt, feature="assessment_insights",
        )  # fmt: skip
    except AIError as exc:
        logger.warning("Assessment insights failed: %s", type(exc).__name__)
        AssessmentAttempt.objects.filter(pk=attempt_id, insights_status=InsightsStatus.GENERATING).update(insights_status=InsightsStatus.FAILED)
        return "failed"
    except Exception:
        logger.exception("Assessment insights crashed")
        AssessmentAttempt.objects.filter(pk=attempt_id, insights_status=InsightsStatus.GENERATING).update(insights_status=InsightsStatus.FAILED)
        return "failed"
    done = AssessmentAttempt.objects.filter(pk=attempt_id, insights_status=InsightsStatus.GENERATING).update(
        insights=data, insights_status=InsightsStatus.READY
    )
    return "ready" if done else "skipped"
