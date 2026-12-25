"""Which plan a company is on, which plan's limits apply, and how much of them it uses."""
import datetime

from django.db import transaction
from django.utils import timezone

from ..models import FREE, Plan, Subscription

# The plans of the FYP-II report (Table 5.4.1). The migration 0002 writes the same rows; this copy brings them back when a
# test (or an admin) emptied the table.
DEFAULT_PLANS = {
    "free": {"name": "Free", "intended_for": "Trying the platform", "price_cents": 0, "max_active_jobs": 2, "max_cv_analyses_per_month": 50, "sort_order": 1},
    "pro": {"name": "Pro", "intended_for": "Small and medium companies", "price_cents": 2900, "max_active_jobs": 10, "max_cv_analyses_per_month": 500, "sort_order": 2},
    "business": {"name": "Business", "intended_for": "Large recruiting teams", "price_cents": 9900, "max_active_jobs": 50, "max_cv_analyses_per_month": 5000, "sort_order": 3},
}


def ensure_default_plans():
    for code, fields in DEFAULT_PLANS.items():
        Plan.objects.get_or_create(code=code, defaults={**fields, "currency": "usd"})


def free_plan():
    return Plan.objects.get_or_create(code=FREE, defaults={**DEFAULT_PLANS[FREE], "currency": "usd"})[0]


def subscription_for(company, lock=False):
    """The company's subscription, created on the Free plan the first time it is asked for.

    `lock` (inside a transaction) holds the row until the transaction ends: it is how two jobs published at the same moment
    are counted one after the other.
    """
    company_id = getattr(company, "pk", company)
    subscription = Subscription.objects.select_related("plan").filter(company_id=company_id).first()
    if subscription is None:
        subscription = Subscription.objects.get_or_create(company_id=company_id, defaults={"plan": free_plan()})[0]
    if lock:
        if not transaction.get_connection().in_atomic_block:
            raise RuntimeError("subscription_for(lock=True) needs a transaction")
        # of=self: only this company's row is locked, never the plan row every company shares
        subscription = Subscription.objects.select_for_update(of=("self",)).select_related("plan").get(pk=subscription.pk)
    return subscription


def effective_plan(subscription):
    """The plan whose limits apply: the subscribed one while it is paid up (past due included, while Stripe retries), else Free."""
    if subscription is None:
        return free_plan()
    return subscription.plan if subscription.in_good_standing else free_plan()


def month_start(now=None):
    now = now or timezone.now()
    return datetime.datetime(now.year, now.month, 1, tzinfo=datetime.timezone.utc)


def next_month_start(now=None):
    start = month_start(now)
    return datetime.datetime(start.year + (start.month == 12), start.month % 12 + 1, 1, tzinfo=datetime.timezone.utc)


def active_jobs(company_id, exclude_job_id=None):
    from apps.Module3_JobPosting.models import JobPosting, JobStatus

    jobs = JobPosting.objects.filter(company_id=company_id, status=JobStatus.OPEN)
    if exclude_job_id is not None:
        jobs = jobs.exclude(pk=exclude_job_id)
    return jobs.count()


def cv_analyses_this_month(company_id, now=None):
    from apps.Module6_CVAnalysis.models import AnalysisStatus, CVAnalysis

    return CVAnalysis.objects.filter(
        application__job__company_id=company_id, status=AnalysisStatus.COMPLETED, analysed_at__gte=month_start(now)
    ).count()


def usage(company):
    """What the billing page shows: the limits in force and how much of them is used."""
    subscription = subscription_for(company)
    plan = effective_plan(subscription)
    return subscription, plan, {
        "active_jobs": active_jobs(subscription.company_id),
        "max_active_jobs": plan.max_active_jobs,
        "cv_analyses_this_month": cv_analyses_this_month(subscription.company_id),
        "max_cv_analyses_per_month": plan.max_cv_analyses_per_month,
        "month_resets_at": next_month_start(),
    }
