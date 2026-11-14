"""The company's own data export (GET /api/company/export/)."""
import pytest

from apps.common.choices import MemberRole
from apps.Module3_JobPosting.tests.conftest import clients, job_factory, team  # noqa: F401
from apps.Module4_ApplicationManagement.models import Application

pytestmark = pytest.mark.django_db
URL = "/api/company/export/"


@pytest.fixture
def application(team, job_factory):  # noqa: F811
    company, users = team
    job = job_factory(company, users[MemberRole.ADMIN], status="open", title="Backend Developer")
    return Application.objects.create(
        job=job, reference="IH-EXPRT1", full_name="Sara Malik", email="sara@example.com", phone="+923001234567",
        education_level="bachelor", institution="FAST", graduation_year=2020, resume_original_name="cv.pdf", answers={"github": "x"},
    )  # fmt: skip


def test_the_admin_downloads_everything_the_company_owns(clients, team, application):
    response = clients[MemberRole.ADMIN].get(URL)
    assert response.status_code == 200 and "attachment" in response["Content-Disposition"]
    body = response.json()
    assert body["company"]["name"] == team[0].name
    assert {m["role"] for m in body["team"]} >= {"admin", "recruiter"}
    assert [j["title"] for j in body["jobs"]] == ["Backend Developer"]
    assert body["applications"][0]["reference"] == "IH-EXPRT1" and body["applications"][0]["answers"] == {"github": "x"}


def test_another_companys_data_is_never_included(clients, application, member_factory, auth_client):
    outsider = auth_client(member_factory(role=MemberRole.ADMIN))
    body = outsider.get(URL).json()
    assert body["jobs"] == [] and body["applications"] == []


@pytest.mark.parametrize("role", [MemberRole.HR_MANAGER, MemberRole.RECRUITER, MemberRole.VIEWER])
def test_only_the_company_admin_may_export(clients, role):
    assert clients[role].get(URL).status_code == 403
