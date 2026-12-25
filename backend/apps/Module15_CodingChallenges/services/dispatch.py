"""Queueing the background jobs after the transaction that needs them has committed.

A dead broker only delays the work: the sweep fails a run that never started so the candidate can retry it.
"""
import logging

from django.db import transaction

logger = logging.getLogger(__name__)


def _send(task_name, object_id):
    from .. import tasks

    task = getattr(tasks, task_name)

    def send():
        try:
            task.delay(str(object_id))
        except Exception:
            logger.exception("Could not queue %s", task_name)

    transaction.on_commit(send)


def generation(challenge_id):
    _send("generate_challenge", challenge_id)


def grading(attempt_id):
    _send("grade_attempt", attempt_id)


def insights(attempt_id):
    _send("generate_insights", attempt_id)
