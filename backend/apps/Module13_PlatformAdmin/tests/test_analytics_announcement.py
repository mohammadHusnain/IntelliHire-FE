"""Platform analytics and the platform announcement."""
import pytest

from apps.common.choices import MemberRole
from apps.Module7_Interviews.models import InterviewSession
from apps.Module7_Interviews.services import links

from ..models import Announcement
from .conftest import ADMIN

pytestmark = pytest.mark.django_db
PUBLIC = "/api/public/announcement/"


class TestAnalytics:
    def test_scores_kpis_and_practice_demand_are_aggregated(self, admin_client, candidate):
        for score, kpi in ((72, 7.0), (45, 5.0)):
            InterviewSession.objects.create(
                kind="mock", candidate_user=candidate, token_hash=links.hash_token(links.new_token()), role_title="Frontend Developer",
                status="evaluated", overall_score=score, question_target=3, report={"metrics": {"confidence": {"score": kpi, "comment": "c"}}},
                expires_at="2099-01-01T00:00:00Z",
            )  # fmt: skip
        body = admin_client.get(f"{ADMIN}analytics/").json()
        assert body["interview_mix"] == {"mock": 2}
        assert body["score_distribution"]["mock"]["70-80"] == 1 and body["score_distribution"]["mock"]["40-50"] == 1
        assert body["kpi_averages"] == {"mock": {"confidence": 6.0}}
        assert body["most_practised_roles"] == [{"role": "Frontend Developer", "sessions": 2}]
        assert len(body["weekly_growth"]) == 13 and set(body["weekly_growth"][-1]) == {"week", "users", "companies", "applications", "interviews"}

    def test_the_most_requested_skills_come_from_published_jobs(self, admin_client, job):
        job.required_skills = ["python", "Django"]
        job.save()
        assert {"skill": "Python", "jobs": 1} in admin_client.get(f"{ADMIN}analytics/").json()["top_required_skills"]

    def test_only_platform_admins(self, clients, auth_client, candidate):
        assert clients[MemberRole.ADMIN].get(f"{ADMIN}analytics/").status_code == 403
        assert auth_client(candidate).get(f"{ADMIN}analytics/").status_code == 403


class TestAnnouncement:
    def test_off_by_default_and_public_is_null(self, admin_client, api_client):
        assert admin_client.get(f"{ADMIN}announcement/").json()["enabled"] is False
        assert api_client.get(PUBLIC).json() == {"announcement": None}

    def test_an_admin_turns_it_on_and_everyone_sees_it(self, admin_client, api_client, platform_admin):
        response = admin_client.put(f"{ADMIN}announcement/", {"enabled": True, "text": "Maintenance tonight.", "tone": "warning"}, format="json")
        assert response.status_code == 200
        assert api_client.get(PUBLIC).json()["announcement"] == {"text": "Maintenance tonight.", "tone": "warning", "audience": "all"}
        assert Announcement.objects.get().updated_by == platform_admin

    def test_the_audience_limits_who_sees_it(self, admin_client, api_client):
        admin_client.put(f"{ADMIN}announcement/", {"enabled": True, "text": "New: talent communities.", "audience": "candidate"}, format="json")
        assert api_client.get(PUBLIC, {"audience": "candidate"}).json()["announcement"]["text"] == "New: talent communities."
        assert api_client.get(PUBLIC, {"audience": "company"}).json() == {"announcement": None}

    def test_it_cannot_be_turned_on_empty(self, admin_client):
        response = admin_client.put(f"{ADMIN}announcement/", {"enabled": True, "text": "  "}, format="json")
        assert response.status_code == 400 and "text" in response.json()

    def test_only_platform_admins_change_it(self, clients):
        assert clients[MemberRole.ADMIN].put(f"{ADMIN}announcement/", {"enabled": True, "text": "x"}, format="json").status_code == 403
