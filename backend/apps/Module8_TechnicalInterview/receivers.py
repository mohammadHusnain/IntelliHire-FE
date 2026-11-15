import logging

from django.db import transaction
from django.dispatch import receiver

from apps.common.errors import ApiError
from apps.Module7_Interviews.signals import interview_evaluated

logger = logging.getLogger(__name__)


@receiver(interview_evaluated, dispatch_uid="technical_interview.invite_after_screening")
def invite_after_screening(sender, session, recommendation, **kwargs):
    """On an automated role, a screening evaluated as `advance` sends the technical invitation by itself.

    `advance` already means the score passed and the candidate fits the role's requirements (services/fit.py). On a
    manual role HR reads the screening and invites. HR can cancel either way. Runs in a savepoint and never raises,
    so it cannot undo the evaluation that triggered it.
    """
    from apps.Module7_Interviews.services.invite import invite

    if session.kind != "screening" or recommendation != "advance" or not session.application_id:
        return
    config = getattr(session.application.job, "screening_config", None)
    if config is None or not config.automated:
        return
    try:
        with transaction.atomic():
            invite(session.application, kind="technical", user=None)
    except ApiError as exc:  # already invited, company suspended, ...
        logger.info("No automatic technical invitation sent (%s)", exc.detail)
    except Exception:
        logger.exception("Could not send the automatic technical invitation")
