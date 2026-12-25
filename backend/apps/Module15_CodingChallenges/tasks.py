from celery import shared_task

from apps.Module5_Foundation.locks import single_run

from .services import attempts, generation, grading, insights


@shared_task(name="coding.generate")
def generate_challenge(challenge_id):
    return generation.generate(challenge_id)


@shared_task(name="coding.grade")
def grade_attempt(attempt_id):
    return grading.grade(attempt_id)


@shared_task(name="coding.insights")
def generate_insights(attempt_id):
    return insights.generate(attempt_id)


@shared_task(name="coding.sweep")
def sweep():
    with single_run("coding.sweep") as acquired:
        if acquired:
            return attempts.sweep()
