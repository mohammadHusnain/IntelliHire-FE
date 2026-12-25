"""FR-104: the plan's limit on active jobs, checked whenever a job is opened (publish, create-and-publish, reopen)."""
import pytest

from apps.Module3_JobPosting.models import JobPosting
from apps.Module3_JobPosting.tests.helpers import future, job_url, payload

from ..models import Plan, SubscriptionStatus
from .conftest import subscribe

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("limits_on")]


def fill_free_plan(company, admin, job_factory):
    return [job_factory(company, admin, status="open") for _ in range(2)]


def test_tc_p08_publishing_a_job_beyond_the_plan_limit_is_refused_with_an_explanation(admin_client, company, admin, job_factory):
    fill_free_plan(company, admin, job_factory)
    draft = job_factory(company, admin, status="draft", deadline=future(10))
    response = admin_client.post(job_url(draft, "publish"))
    assert response.status_code == 402
    body = response.json()
    assert body["code"] == "plan_limit"
    assert body["detail"] == "The Free plan allows 2 active jobs at a time. Close an open job, or upgrade the plan on the Billing page, to publish this one."
    draft.refresh_from_db()
    assert draft.status == "draft" and draft.form_slug is None


def test_create_and_publish_beyond_the_limit_saves_nothing(admin_client, company, admin, job_factory):
    fill_free_plan(company, admin, job_factory)
    response = admin_client.post("/api/jobs/", {**payload(), "publish": True}, format="json")
    assert response.status_code == 402 and JobPosting.objects.filter(company=company).count() == 2
    assert admin_client.post("/api/jobs/", payload(), format="json").status_code == 201  # a draft is always fine


def test_reopening_beyond_the_limit_is_refused(admin_client, company, admin, job_factory):
    fill_free_plan(company, admin, job_factory)
    closed = job_factory(company, admin, status="closed")
    response = admin_client.post(job_url(closed, "reopen"), {"deadline": future(5).isoformat()}, format="json")
    assert response.status_code == 402 and response.json()["code"] == "plan_limit"
    closed.refresh_from_db()
    assert closed.status == "closed"


def test_closing_a_job_makes_room_and_drafts_or_closed_jobs_do_not_count(admin_client, company, admin, job_factory):
    first, _ = fill_free_plan(company, admin, job_factory)
    job_factory(company, admin, status="closed")
    job_factory(company, admin, status="draft")
    assert admin_client.post(job_url(first, "close")).status_code == 200
    draft = job_factory(company, admin, status="draft", deadline=future(10))
    assert admin_client.post(job_url(draft, "publish")).status_code == 200


def test_a_paid_plan_raises_the_limit(admin_client, company, admin, job_factory):
    subscribe(company, plan="pro")
    for _ in range(9):
        job_factory(company, admin, status="open")
    draft = job_factory(company, admin, status="draft", deadline=future(10))
    assert admin_client.post(job_url(draft, "publish")).status_code == 200
    another = job_factory(company, admin, status="draft", deadline=future(10))
    response = admin_client.post(job_url(another, "publish"))
    assert response.status_code == 402 and "The Pro plan allows 10 active jobs" in response.json()["detail"]


def test_past_due_keeps_the_paid_limit_while_stripe_retries_and_unpaid_falls_back_to_free(admin_client, company, admin, job_factory):
    fill_free_plan(company, admin, job_factory)
    subscribe(company, plan="pro", status=SubscriptionStatus.PAST_DUE)
    assert admin_client.post(job_url(job_factory(company, admin, status="draft", deadline=future(10)), "publish")).status_code == 200
    subscribe(company, plan="pro", status=SubscriptionStatus.UNPAID)
    response = admin_client.post(job_url(job_factory(company, admin, status="draft", deadline=future(10)), "publish"))
    assert response.status_code == 402 and "The Free plan" in response.json()["detail"]


def test_other_companies_jobs_do_not_count(admin_client, company, admin, job_factory, member_factory):
    from apps.common.choices import MemberRole

    other_admin = member_factory(MemberRole.ADMIN)
    for _ in range(3):
        job_factory(other_admin.company_membership.company, other_admin, status="open")
    assert admin_client.post(job_url(job_factory(company, admin, status="draft", deadline=future(10)), "publish")).status_code == 200


def test_an_admin_can_change_a_plan_limit(admin_client, company, admin, job_factory):
    Plan.objects.filter(code="free").update(max_active_jobs=1)
    job_factory(company, admin, status="open")
    response = admin_client.post(job_url(job_factory(company, admin, status="draft", deadline=future(10)), "publish"))
    assert response.status_code == 402 and "allows 1 active job at a time" in response.json()["detail"]


def test_with_the_limits_switched_off_nothing_is_checked(admin_client, company, admin, job_factory, settings):
    settings.BILLING_ENFORCE_LIMITS = False
    fill_free_plan(company, admin, job_factory)
    assert admin_client.post(job_url(job_factory(company, admin, status="draft", deadline=future(10)), "publish")).status_code == 200
