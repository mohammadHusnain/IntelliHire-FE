from celery import shared_task

from apps.Module5_Foundation.locks import single_run

from .services import attempts, generation, insights


@shared_task(name="assessments.generate")
def generate_questions(assessment_id):
    return generation.generate(assessment_id)


@shared_task(name="assessments.insights")
def generate_insights(attempt_id):
    return insights.generate(attempt_id)


@shared_task(name="assessments.sweep")
def sweep():
    with single_run("assessments.sweep") as acquired:
        if acquired:
            return attempts.sweep()
