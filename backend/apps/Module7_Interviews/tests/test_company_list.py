"""The company-wide interviews list (GET /api/interviews/): every screening and technical interview of the company."""
import pytest

from apps.common.choices import MemberRole

pytestmark = pytest.mark.django_db
URL = "/api/interviews/"


def test_it_lists_every_job_newest_first_with_the_job(clients, team, job, job_factory, application_factory, session_factory):
    company, users = team
    other_job = job_factory(company, users[MemberRole.ADMIN], status="open", title="Data Analyst")
    first = session_factory(application_factory(job))
    second = session_factory(application_factory(other_job), kind="technical")
    rows = clients[MemberRole.VIEWER].get(URL).json()["results"]
    assert [r["id"] for r in rows] == [str(second.pk), str(first.pk)]
    assert rows[0]["job"] == {"id": str(other_job.pk), "title": "Data Analyst"}


def test_filters_by_kind_status_job_and_search(clients, job, application_factory, session_factory):
    session_factory(application_factory(job, full_name="Ali Raza"))
    technical = session_factory(application_factory(job, full_name="Zara Khan"), kind="technical", status="evaluated")
    client = clients[MemberRole.ADMIN]
    assert [r["id"] for r in client.get(URL, {"kind": "technical"}).json()["results"]] == [str(technical.pk)]
    assert [r["id"] for r in client.get(URL, {"status": "evaluated"}).json()["results"]] == [str(technical.pk)]
    assert [r["id"] for r in client.get(URL, {"search": "zara"}).json()["results"]] == [str(technical.pk)]
    assert client.get(URL, {"job": str(job.pk)}).json()["count"] == 2
    assert client.get(URL, {"kind": "oral"}).json()["code"] == "invalid_filter"
    assert client.get(URL, {"job": "not-a-uuid"}).json()["code"] == "invalid_filter"


def test_another_company_sees_none_of_them(job, application_factory, session_factory, member_factory, auth_client):
    session_factory(application_factory(job))
    outsider = auth_client(member_factory(role=MemberRole.ADMIN))
    assert outsider.get(URL).json()["count"] == 0


def test_candidates_and_anonymous_are_refused(api_client, auth_client, user_factory):
    assert api_client.get(URL).status_code == 401
    assert auth_client(user_factory()).get(URL).status_code == 403
