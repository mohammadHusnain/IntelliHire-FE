import math

import pytest

from apps.Module5_Foundation.ai.providers.fake import FakeProvider
from apps.Module5_Foundation.models import PromptTemplate

from ..models import AssessmentQuestion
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


@pytest.fixture
def candidate(user_factory):
    return user_factory(full_name="Sara Malik", email="sara@example.com")


@pytest.fixture
def me(candidate, auth_client):
    return auth_client(candidate)


@pytest.fixture
def other(user_factory, auth_client):
    return auth_client(user_factory(full_name="Omar Khan", email="omar@example.com"))


FORM = {
    "title": "React.js Developer Assessment", "job_role": "Frontend Developer", "job_description": "Build React apps with hooks and state management.",
    "skills": ["React.js", "JavaScript"], "difficulty": "intermediate", "question_count": 10, "duration_minutes": 20, "instructions": "",
}  # fmt: skip


def raw_question(n, topic="React Hooks", difficulty="intermediate", correct=1):
    """A valid model question; `n` makes its wording unique so the duplicate check never trips."""
    return {
        "question": f"Which statement about w{n}a and w{n}b with w{n}c is true during w{n}d runs?",
        "options": [f"Alpha {n}", f"Beta {n}", f"Gamma {n}", f"Delta {n}"], "correct_index": correct,
        "explanation": f"Option {correct} is what the framework guarantees for case {n}.", "topic": topic, "difficulty": difficulty,
    }  # fmt: skip


def batch(start, count, topic=None, **kwargs):
    """The model's reply for one call: `count` questions numbered from `start`, spread over three topics unless one is given."""
    topics = ["React Hooks", "State Management", "Component Architecture"]
    return {"questions": [raw_question(start + i, topic=topic or topics[(start + i) % 3], **kwargs) for i in range(count)]}


def queue_questions(total, size=8):
    """Script the model for a whole test of `total` questions: batches of `size`, then the remainder."""
    start = 0
    for _ in range(math.ceil(total / size)):
        count = min(size, total - start)
        FakeProvider.queue_chat(batch(start, count))
        start += count


@pytest.fixture
def commit(django_capture_on_commit_callbacks):
    """Run what a request leaves for after the commit (the background task, which runs inline in tests)."""

    def run():
        return django_capture_on_commit_callbacks(execute=True)

    return run


@pytest.fixture
def make_assessment(me, commit):
    """Create an assessment through the API and let its questions be written; returns the detail JSON."""

    def make(client=None, total=None, **over):
        client = client or me
        form = {**FORM, **over}
        queue_questions(total or form["question_count"])
        with commit():
            response = client.post("/api/candidate/assessments/", form, format="json")
        assert response.status_code == 201, response.content
        return client.get(f"/api/candidate/assessments/{response.json()['id']}/").json()

    return make


@pytest.fixture
def ready(make_assessment):
    return make_assessment()


def key_of(assessment_id):
    """position -> correct_index straight from the database (what the candidate must never receive)."""
    return {q.position: q.correct_index for q in AssessmentQuestion.objects.filter(assessment_id=assessment_id)}


def picks(client, attempt, right=0, wrong=0, skip_rest=True):
    """Answer an open attempt: the first `right` questions correctly, then `wrong` wrongly; the rest are left alone.
    Returns the list of answer items sent."""
    keys = key_of(attempt["assessment_id"])
    items = []
    for number, question in enumerate(attempt["questions"]):
        correct = keys[question["position"]]
        if number < right:
            items.append({"question_id": question["id"], "selected_index": correct})
        elif number < right + wrong:
            items.append({"question_id": question["id"], "selected_index": (correct + 1) % 4})
    if items:
        response = client.put(f"/api/candidate/assessment-attempts/{attempt['id']}/answers/", {"answers": items}, format="json")
        assert response.status_code == 200, response.content
    return items


@pytest.fixture
def start(me):
    def go(assessment, client=None):
        response = (client or me).post(f"/api/candidate/assessments/{assessment['id']}/attempts/")
        assert response.status_code in (200, 201), response.content
        return response.json()

    return go
