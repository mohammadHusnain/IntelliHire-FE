"""The plan limits (FR-104): checked before a job is opened and before a CV analysis runs.

Called by Module 3 (publish and reopen) and Module 6 (the CV pipeline) through function-level imports, so those modules
never depend on this one when they are loaded. BILLING_ENFORCE_LIMITS off turns every check into a no-op.
"""
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.common.errors import ApiError

from . import plans

PLAN_LIMIT_STATUS = 402  # Payment Required: the request is fine, the plan is too small for it


def enforcing():
    return settings.BILLING_ENFORCE_LIMITS


def _plural(count, word):
    return f"{count} {word}" if count == 1 else f"{count} {word}s"


def ensure_can_open_job(job):
    """Raise unless the company's plan has room for one more open job. Runs inside the transaction that opens `job`.

    The company's subscription row is locked first, so two jobs opened at the same moment are counted one after the
    other and cannot both take the last place.
    """
    if not enforcing():
        return
    subscription = plans.subscription_for(job.company_id, lock=True)
    plan = plans.effective_plan(subscription)
    if plans.active_jobs(job.company_id, exclude_job_id=job.pk) >= plan.max_active_jobs:
        raise ApiError(
            f"The {plan.name} plan allows {_plural(plan.max_active_jobs, 'active job')} at a time. "
            "Close an open job, or upgrade the plan on the Billing page, to publish this one.",
            "plan_limit", PLAN_LIMIT_STATUS,
        )  # fmt: skip


def cv_analysis_wait_until(company_id, now=None):
    """None when the company may have one more CV analysed now; else when to try again (the next month).

    An analysis over the limit is not lost: it stays queued with a reason and starts on the 1st, or as soon as a bigger
    plan is active (see `release_waiting_analyses`).
    """
    if not enforcing():
        return None
    subscription = plans.Subscription.objects.select_related("plan").filter(company_id=company_id).first()
    plan = plans.effective_plan(subscription)
    if plans.cv_analyses_this_month(company_id, now) < plan.max_cv_analyses_per_month:
        return None
    return plans.next_month_start(now)


def release_waiting_analyses(company_id):
    """Start the CV analyses that were waiting for the monthly limit, after the company moved to a bigger plan."""
    from apps.Module6_CVAnalysis.models import AnalysisStatus, CVAnalysis
    from apps.Module6_CVAnalysis.services import pipeline

    waiting = CVAnalysis.objects.filter(application__job__company_id=company_id, status=AnalysisStatus.QUEUED, failure_reason=pipeline.REASON_PLAN_LIMIT)
    ids = list(waiting.values_list("application_id", flat=True))
    if ids:
        CVAnalysis.objects.filter(application_id__in=ids, status=AnalysisStatus.QUEUED).update(next_attempt_at=timezone.now())
        transaction.on_commit(lambda: pipeline.enqueue(ids))
    return len(ids)
