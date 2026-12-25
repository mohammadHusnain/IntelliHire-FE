from datetime import timedelta

import pytest
from django.utils import timezone

from apps.Module5_Foundation.ai.providers.fake import FakeProvider
from apps.Module5_Foundation.models import PromptTemplate

from ..execution.fake import FakeExecutor
from ..models import CodingAttempt, CodingChallenge
from ..prompts import TEMPLATES


@pytest.fixture(autouse=True)
def fake_ai(db):
    """A fresh scripted provider per test, and the two prompt templates (transaction tests flush what the migration seeded)."""
    FakeProvider.reset()
    for template in TEMPLATES:
        if not PromptTemplate.objects.filter(key=template["key"], is_active=True).exists():
            PromptTemplate.objects.create(version=1, is_active=True, **template)
    yield FakeProvider
    FakeProvider.reset()


@pytest.fixture(autouse=True)
def sandbox(settings):
    """Real code runs through the local runner (it is what a developer machine uses); individual tests switch to the fake."""
    FakeExecutor.reset()
    settings.CODE_EXEC_BACKEND = "local"
    settings.CODE_EXEC_ALLOW_LOCAL = True
    settings.CODING_TIME_LIMIT_SECONDS = 3
    yield
    FakeExecutor.reset()


@pytest.fixture
def candidate(user_factory):
    return user_factory(full_name="Sara Malik", email="sara@example.com")


@pytest.fixture
def me(candidate, auth_client):
    return auth_client(candidate)


@pytest.fixture
def other(user_factory, auth_client):
    return auth_client(user_factory(full_name="Omar Khan", email="omar@example.com"))


FORM = {"language": "python", "difficulty": "intermediate", "kind": "algorithm", "topic": "", "notes": "", "duration_minutes": 15}

SUM_REFERENCE = "import sys\nprint(sum(int(x) for x in sys.stdin.read().split()))\n"
SUM_CORRECT = "import sys\nprint(sum(int(x) for x in sys.stdin.read().split()))\n"
SUM_TWO_ONLY = "a, b = map(int, input().split())\nprint(a + b)\n"  # passes the two-number tests only
SUM_SECRET = "SECRET_TEST_INPUT_9876"


def sum_tests():
    return [
        {"input": "1 2\n", "expected_output": "3", "visible": True, "note": "two numbers"},
        {"input": "5 7\n", "expected_output": "12", "visible": True, "note": ""},
        {"input": "0 0\n", "expected_output": "0", "visible": False, "note": "zeros"},
        {"input": "-3 3\n", "expected_output": "0", "visible": False, "note": "negatives"},
        {"input": "100 200 300\n", "expected_output": "600", "visible": False, "note": "three numbers"},
        {"input": "41\n", "expected_output": "41", "visible": False, "note": "one number"},
        {"input": "9 9 9 9\n", "expected_output": "36", "visible": False, "note": "four numbers"},
    ]


def problem(**over):
    """A valid model reply for 'sum the numbers on the input'."""
    data = {
        "title": "Sum of numbers", "statement": "Read integers separated by spaces and print their sum.",
        "input_format": "One line with integers separated by spaces.", "output_format": "One integer.", "constraints": ["1 <= count <= 100"],
        "starter_code": "import sys\n\n# write your solution here\n", "reference_solution": SUM_REFERENCE, "sql_schema": "", "order_matters": True,
        "tests": sum_tests(),
    }  # fmt: skip
    data.update(over)
    return data


SQL_SCHEMA = "CREATE TABLE people (id INTEGER PRIMARY KEY, name TEXT, age INTEGER);"


def sql_problem(**over):
    inserts = [
        "INSERT INTO people VALUES (1,'Ann',30),(2,'Bob',17),(3,'Cy',45);",
        "INSERT INTO people VALUES (1,'Dee',18);",
        "INSERT INTO people VALUES (1,'Eve',5),(2,'Fay',9);",
        "INSERT INTO people VALUES (1,'Gus',65),(2,'Hal',66),(3,'Ian',20);",
        "INSERT INTO people VALUES (1,'Jo',40),(2,'Kim',17),(3,'Lee',18),(4,'Max',99);",
        "INSERT INTO people VALUES (1,'Ned',NULL),(2,'Oz',21);",
    ]
    expected = ["Ann\nCy", "Dee", "", "Gus\nHal\nIan", "Jo\nLee\nMax", "Oz"]
    data = problem(
        title="Adults", statement="List the names of people aged 18 or more, ordered by id.", reference_solution="SELECT name FROM people WHERE age >= 18 ORDER BY id;",
        sql_schema=SQL_SCHEMA, starter_code="SELECT 1;\n",
        tests=[{"input": i, "expected_output": e, "visible": n < 2, "note": ""} for n, (i, e) in enumerate(zip(inserts, expected))],
    )  # fmt: skip
    data.update(over)
    return data


@pytest.fixture
def commit(django_capture_on_commit_callbacks):
    """Run what a request leaves for after the commit (the background tasks, which run inline in tests)."""

    def run():
        return django_capture_on_commit_callbacks(execute=True)

    return run


@pytest.fixture
def make_challenge(me, commit):
    """Create a challenge through the API and let its problem be written; returns the detail JSON."""

    def make(client=None, data=None, **over):
        client = client or me
        FakeProvider.queue_chat(data or problem())
        with commit():
            response = client.post("/api/candidate/coding/challenges/", {**FORM, **over}, format="json")
        assert response.status_code == 201, response.content
        return client.get(f"/api/candidate/coding/challenges/{response.json()['id']}/").json()

    return make


@pytest.fixture
def ready(make_challenge):
    challenge = make_challenge()
    assert challenge["generation_status"] == "ready", challenge
    return challenge


@pytest.fixture
def start(me):
    def go(challenge, client=None):
        response = (client or me).post(f"/api/candidate/coding/challenges/{challenge['id']}/attempts/")
        assert response.status_code in (200, 201), response.content
        return response.json()

    return go


@pytest.fixture
def finish(me, commit):
    """Submit an attempt with some code and return the report once grading has run."""

    def go(attempt, code, client=None):
        client = client or me
        with commit():
            response = client.post(f"/api/candidate/coding/attempts/{attempt['id']}/submit/", {"code": code}, format="json")
        assert response.status_code == 200, response.content
        return client.get(f"/api/candidate/coding/attempts/{attempt['id']}/report/").json()

    return go


def expire(attempt_id, seconds=60):
    """Move an attempt's deadline into the past (the clock is the server's, so this is how time passes in a test)."""
    past = timezone.now() - timedelta(seconds=seconds)
    CodingAttempt.objects.filter(pk=attempt_id).update(deadline=past, started_at=past - timedelta(minutes=15))


def walk(value):
    """Every key and every string in a JSON value, to prove a secret appears nowhere."""
    if isinstance(value, dict):
        for key, item in value.items():
            yield key
            yield from walk(item)
    elif isinstance(value, list):
        for item in value:
            yield from walk(item)
    elif isinstance(value, str):
        yield value


def challenge_row(challenge_id):
    return CodingChallenge.objects.get(pk=challenge_id)
