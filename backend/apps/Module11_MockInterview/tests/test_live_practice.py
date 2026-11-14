"""A practice interview is a 3-minute live call: the token for the call, the call becoming feedback, clearing history."""
import pytest

from apps.Module7_Interviews.live.prompts import build_system_prompt
from apps.Module7_Interviews.live.session import begin_live, finish_live
from apps.Module7_Interviews.models import InterviewSession
from apps.Module7_Interviews.rubrics import metrics_for
from apps.Module7_Interviews.services import engine
from apps.Module7_Interviews.services.kinds import rules_for

from ..models import MockInterviewSession
from .conftest import create

pytestmark = pytest.mark.django_db
URL = "/api/mock-interviews/"
CALL = [
    {"role": "interviewer", "text": "Hi, I'm Alex. How would you design a REST API for orders?"},
    {"role": "candidate", "text": "I would start from the resources and use proper status codes."},
    {"role": "interviewer", "text": "How would you version it?"},
    {"role": "candidate", "text": "A version prefix in the path, and deprecation headers."},
]


class TestTheLiveToken:
    def test_the_token_opens_this_session_through_the_live_channel(self, me):
        session_id = create(me).json()["id"]
        response = me.post(f"{URL}{session_id}/live/")
        assert response.status_code == 200 and response.json()["seconds"] == 180
        session = engine.session_for_token(response.json()["token"])
        assert str(session.pk) == session_id

    def test_a_new_token_replaces_the_old_one(self, me):
        session_id = create(me).json()["id"]
        first = me.post(f"{URL}{session_id}/live/").json()["token"]
        me.post(f"{URL}{session_id}/live/")
        with pytest.raises(Exception):
            engine.session_for_token(first)

    def test_a_finished_session_gets_no_token(self, me):
        session_id = create(me).json()["id"]
        InterviewSession.objects.filter(pk=session_id).update(status="evaluated")
        assert me.post(f"{URL}{session_id}/live/").json()["code"] == "session_closed"

    def test_only_the_owner_can_get_a_token(self, me, auth_client, user_factory):
        session_id = create(me).json()["id"]
        assert auth_client(user_factory()).post(f"{URL}{session_id}/live/").status_code == 404

    def test_the_typed_path_is_refused_for_a_practice_call(self, me):
        session_id = create(me).json()["id"]
        assert me.post(f"{URL}{session_id}/start/").json()["code"] == "use_live_channel"


class TestTheCall:
    def test_the_interviewer_is_briefed_from_the_form(self, me):
        session = InterviewSession.objects.get(pk=create(me, details={"focus": ["FastAPI"], "notes": "Ask about testing."}).json()["id"])
        text = build_system_prompt(session, rules_for("mock"))
        for expected in ("supportive interview coach", "Backend Developer", "FastAPI", "Mid level", "Ask about testing.", "about 3 minutes"):
            assert expected in text

    def test_a_finished_call_becomes_kpi_feedback_with_the_transcript(self, me, hooks, django_capture_on_commit_callbacks):
        hooks.install(question=False)
        session = InterviewSession.objects.get(pk=create(me).json()["id"])
        begin_live(session)
        with django_capture_on_commit_callbacks(execute=True):
            finish_live(session, CALL, "time_up")
        body = me.get(f"{URL}{session.pk}/").json()
        assert body["status"] == "evaluated" and body["feedback_status"] == "ready" and body["overall_score"] == 80.0
        assert set(body["report"]["metrics"]) == set(metrics_for("mock")) and body["report"]["recommendations"]
        assert [t["question"] for t in body["transcript"]][1] == "How would you version it?"
        assert all(t["answer_source"] == "voice" for t in body["transcript"])
        progress = me.get(f"{URL}progress/").json()
        assert progress["metric_averages"]["confidence"] == 8.0


class TestClearingHistory:
    def test_clear_deletes_every_session_but_keeps_the_allowance(self, me):
        for _ in range(2):
            session_id = create(me).json()["id"]
            InterviewSession.objects.filter(pk=session_id).update(status="evaluated")
        assert me.post(f"{URL}clear/").json() == {"deleted": 2}
        assert me.get(URL).json()["count"] == 0
        assert MockInterviewSession.objects.filter(deleted_at__isnull=False).count() == 2

    def test_clear_only_touches_my_sessions(self, me, auth_client, user_factory):
        other = auth_client(user_factory())
        create(other)
        me.post(f"{URL}clear/")
        assert other.get(URL).json()["count"] == 1
