"""Platform analytics for the admin reports page: interview outcomes, KPI averages, practice demand and weekly growth.

Every number is an aggregate; no row identifies a person. Interview scores and KPIs are read from evaluated sessions
(deleted practice sessions keep no score, so they never count).
"""
from collections import Counter
from datetime import timedelta

from django.db.models import Count, Q
from django.db.models.functions import TruncWeek
from django.utils import timezone

WEEKS = 12
KPI_SAMPLE = 2000  # the most recent evaluated interviews whose KPIs are averaged
TOP = 10


def _weekly(queryset, field, since):
    rows = queryset.filter(**{f"{field}__gte": since}).annotate(week=TruncWeek(field)).values("week").annotate(n=Count("pk"))
    return {row["week"].date().isoformat(): row["n"] for row in rows}


def _score_distribution(sessions):
    """Evaluated interviews per 10-point score band, per kind."""
    bands = [f"{low}-{low + 10}" for low in range(0, 100, 10)]
    result = {}
    for kind, score in sessions.filter(overall_score__isnull=False).values_list("kind", "overall_score"):
        counts = result.setdefault(kind, dict.fromkeys(bands, 0))
        counts[bands[min(9, int(score // 10))]] += 1
    return result


def _kpi_averages(sessions):
    """Average 0 to 10 per KPI and per kind over the most recent evaluated interviews that have KPI scores."""
    totals = {}
    for kind, report in sessions.filter(status="evaluated").order_by("-completed_at").values_list("kind", "report")[:KPI_SAMPLE]:
        for name, item in ((report or {}).get("metrics") or {}).items():
            bucket = totals.setdefault(kind, {}).setdefault(name, [0.0, 0])
            bucket[0] += float(item.get("score") or 0)
            bucket[1] += 1
    return {kind: {name: round(total / count, 2) for name, (total, count) in metrics.items()} for kind, metrics in totals.items()}


def analytics():
    from apps.Module1_Authentication.models import User
    from apps.Module2_CompanyManagement.models import Company
    from apps.Module3_JobPosting.models import JobPosting
    from apps.Module4_ApplicationManagement.models import Application
    from apps.Module7_Interviews.models import InterviewSession

    now = timezone.now()
    since = (now - timedelta(weeks=WEEKS)).replace(hour=0, minute=0, second=0, microsecond=0)
    sessions = InterviewSession.objects.filter(Q(mock__isnull=True) | Q(mock__deleted_at__isnull=True))

    first_monday = since.date() - timedelta(days=since.weekday())
    weeks = [first_monday + timedelta(weeks=i) for i in range(WEEKS + 1)]
    series = {
        "users": _weekly(User.objects.all(), "date_joined", since),
        "companies": _weekly(Company.objects.all(), "created_at", since),
        "applications": _weekly(Application.objects.all(), "submitted_at", since),
        "interviews": _weekly(sessions, "invited_at", since),
    }
    growth = [{"week": w.isoformat(), **{name: data.get(w.isoformat(), 0) for name, data in series.items()}} for w in weeks]

    skills = Counter()
    for required in JobPosting.objects.exclude(status="draft").values_list("required_skills", flat=True):
        skills.update(str(s).strip().title() for s in (required or []) if str(s).strip())

    return {
        "interview_mix": dict(sessions.values_list("kind").annotate(n=Count("pk")).values_list("kind", "n")),
        "score_distribution": _score_distribution(sessions),
        "kpi_averages": _kpi_averages(sessions),
        "most_practised_roles": [
            {"role": role, "sessions": n}
            for role, n in sessions.filter(kind="mock").values_list("role_title").annotate(n=Count("pk")).order_by("-n", "role_title").values_list("role_title", "n")[:TOP]
        ],
        "top_required_skills": [{"skill": skill, "jobs": n} for skill, n in skills.most_common(TOP)],
        "weekly_growth": growth,
    }
