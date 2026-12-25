"""FR-104: the plan's monthly CV analysis limit. Over it, a CV is not lost: it waits in the queue for the next month or a bigger plan."""
import datetime

import pytest
from django.utils import timezone

from apps.Module5_Foundation.ai.providers.fake import FakeProvider
from apps.Module6_CVAnalysis.models import CVAnalysis
from apps.Module6_CVAnalysis.services import pipeline
from apps.Module6_CVAnalysis.tests.conftest import _fresh_ai, _rule_based_only, analysed, application_factory, job, team  # noqa: F401

from ..models import Plan
from ..services import limits, plans
from .conftest import subscribe

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("limits_on")]


@pytest.fixture
def one_a_month():
    Plan.objects.filter(code="free").update(max_cv_analyses_per_month=1)


def test_a_cv_over_the_monthly_limit_waits_for_next_month_without_an_ai_call(one_a_month, analysed, application_factory, job):
    analysed()
    extra = application_factory(job)
    FakeProvider.reset()
    assert pipeline.analyse(extra.pk) == "plan_limit"
    analysis = CVAnalysis.objects.get(application=extra)
    assert analysis.status == "queued" and analysis.attempts == 0 and analysis.failure_reason == pipeline.REASON_PLAN_LIMIT
    assert analysis.next_attempt_at == plans.next_month_start() and FakeProvider.calls == []


def test_a_bigger_plan_lets_the_next_cv_through(one_a_month, analysed, application_factory, job):
    analysed()
    subscribe(job.company, plan="pro")
    assert limits.cv_analysis_wait_until(job.company_id) is None
    analysed()  # completes: the Pro plan allows 500 a month


def test_the_count_starts_again_each_month(one_a_month, analysed, job):
    application = analysed()
    CVAnalysis.objects.filter(application=application).update(analysed_at=plans.month_start() - datetime.timedelta(minutes=1))
    assert limits.cv_analysis_wait_until(job.company_id) is None


def test_releasing_starts_only_the_analyses_that_waited_for_the_plan(application_factory, job):
    waiting = application_factory(job)
    capped_daily = application_factory(job)
    later = plans.next_month_start()
    CVAnalysis.objects.filter(application=waiting).update(failure_reason=pipeline.REASON_PLAN_LIMIT, next_attempt_at=later)
    CVAnalysis.objects.filter(application=capped_daily).update(failure_reason=pipeline.REASON_CAPPED, next_attempt_at=later)
    assert limits.release_waiting_analyses(job.company_id) == 1
    assert CVAnalysis.objects.get(application=waiting).next_attempt_at <= timezone.now()
    assert CVAnalysis.objects.get(application=capped_daily).next_attempt_at == later


def test_next_month_start_rolls_over_the_year():
    utc = datetime.timezone.utc
    december = datetime.datetime(2026, 12, 25, 10, tzinfo=utc)
    assert plans.next_month_start(december) == datetime.datetime(2027, 1, 1, tzinfo=utc)
    assert plans.month_start(december) == datetime.datetime(2026, 12, 1, tzinfo=utc)
