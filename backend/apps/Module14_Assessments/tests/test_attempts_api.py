"""Taking the test: the timer, saving answers, scoring, the report, the AI insights, progress, and the answer key staying secret."""
import json
from datetime import timedelta

from django.utils import timezone

from apps.Module5_Foundation.ai.errors import AIUnavailable

from ..models import Assessment, AssessmentAttempt, AssessmentQuestion, AttemptAnswer
from ..services import attempts as attempt_service
from .conftest import FORM, key_of, picks

BASE = "/api/candidate/"
ATTEMPT = BASE + "assessment-attempts/"


def submit(client, attempt, items=None):
    return client.post(f"{ATTEMPT}{attempt['id']}/submit/", {"answers": items} if items is not None else {}, format="json")


def finish(client, attempt, commit, right=0, wrong=0):
    picks(client, attempt, right, wrong)
    with commit():
        response = submit(client, attempt)
    assert response.status_code == 200, response.content
    return response.json()


def age(attempt, started_minutes_ago, deadline_minutes_ago):
    """Move a sitting back in time (the clock belongs to the server, so tests change what the server stored)."""
    now = timezone.now()
    AssessmentAttempt.objects.filter(pk=attempt["id"]).update(
        started_at=now - timedelta(minutes=started_minutes_ago), deadline=now - timedelta(minutes=deadline_minutes_ago)
    )


# --- starting ---------------------------------------------------------------------------------------------------------


def test_starting_begins_the_countdown_now(me, ready):
    before = timezone.now()
    response = me.post(f"{BASE}assessments/{ready['id']}/attempts/")
    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "in_progress" and body["number"] == 1 and body["total_questions"] == 10 and len(body["questions"]) == 10
    assert body["duration_minutes"] == 20 and 20 * 60 - 5 <= body["remaining_seconds"] <= 20 * 60
    attempt = AssessmentAttempt.objects.get(pk=body["id"])
    assert attempt.started_at >= before and attempt.deadline - attempt.started_at == timedelta(minutes=20)


def test_the_timer_does_not_run_while_the_questions_are_written_or_waiting(me, ready):
    Assessment.objects.filter(pk=ready["id"]).update(generated_at=timezone.now() - timedelta(days=3))
    body = me.post(f"{BASE}assessments/{ready['id']}/attempts/").json()
    assert body["remaining_seconds"] >= 20 * 60 - 5


def test_starting_again_resumes_the_open_sitting(me, ready, start):
    first = start(ready)
    response = me.post(f"{BASE}assessments/{ready['id']}/attempts/")
    assert response.status_code == 200 and response.json()["id"] == first["id"]
    assert AssessmentAttempt.objects.filter(assessment_id=ready["id"]).count() == 1


def test_an_assessment_that_is_not_ready_cannot_be_started(me, commit, fake_ai):
    created = me.post(BASE + "assessments/", FORM, format="json").json()
    response = me.post(f"{BASE}assessments/{created['id']}/attempts/")
    assert response.status_code == 409 and response.json()["code"] == "assessment_not_ready"


def test_the_questions_come_in_order_with_four_options_and_a_topic(me, ready, start):
    body = start(ready)
    assert [q["position"] for q in body["questions"]] == list(range(1, 11))
    assert all(len(q["options"]) == 4 and q["topic"] and q["difficulty"] for q in body["questions"])


# --- the answer key stays on the server -----------------------------------------------------------------------------


def test_the_answer_key_and_the_explanations_are_never_sent_during_a_sitting(me, ready, start):
    attempt = start(ready)
    explanations = list(AssessmentQuestion.objects.filter(assessment_id=ready["id"]).values_list("explanation", flat=True))
    responses = [
        json.dumps(attempt),
        me.get(f"{ATTEMPT}{attempt['id']}/").content.decode(),
        me.get(f"{BASE}assessments/{ready['id']}/").content.decode(),
        me.get(f"{BASE}assessments/").content.decode(),
        me.get(f"{BASE}assessments/{ready['id']}/attempts/").content.decode(),
        me.get(f"{BASE}assessments/progress/").content.decode(),
    ]
    picks(me, attempt, right=3)
    saved = me.put(f"{ATTEMPT}{attempt['id']}/answers/", {"answers": [{"question_id": attempt["questions"][0]["id"], "selected_index": 0}]}, format="json")
    responses.append(saved.content.decode())
    for text in responses:
        assert "correct_index" not in text and "explanation" not in text and not any(e in text for e in explanations)


def test_the_report_is_not_available_until_the_sitting_is_over(me, ready, start):
    attempt = start(ready)
    response = me.get(f"{ATTEMPT}{attempt['id']}/report/")
    assert response.status_code == 409 and response.json()["code"] == "attempt_in_progress"


# --- saving answers -----------------------------------------------------------------------------------------------------


def test_answers_are_saved_as_you_go_and_come_back_on_resume(me, ready, start):
    attempt = start(ready)
    first, second = attempt["questions"][0]["id"], attempt["questions"][1]["id"]
    response = me.put(f"{ATTEMPT}{attempt['id']}/answers/", {"answers": [{"question_id": first, "selected_index": 2}, {"question_id": second, "selected_index": 0}]}, format="json")
    assert response.status_code == 200 and response.json()["saved"] == 2 and response.json()["remaining_seconds"] > 0
    me.put(f"{ATTEMPT}{attempt['id']}/answers/", {"answers": [{"question_id": first, "selected_index": 3}]}, format="json")  # changing an answer
    again = me.get(f"{ATTEMPT}{attempt['id']}/").json()
    assert again["answers"] == {first: 3, second: 0}
    assert AttemptAnswer.objects.filter(attempt_id=attempt["id"]).count() == 2


def test_an_answer_can_be_cleared(me, ready, start):
    attempt = start(ready)
    question = attempt["questions"][0]["id"]
    me.put(f"{ATTEMPT}{attempt['id']}/answers/", {"answers": [{"question_id": question, "selected_index": 1}]}, format="json")
    me.put(f"{ATTEMPT}{attempt['id']}/answers/", {"answers": [{"question_id": question, "selected_index": None}]}, format="json")
    assert me.get(f"{ATTEMPT}{attempt['id']}/").json()["answers"] == {question: None}


def test_bad_answers_are_refused(me, ready, start, make_assessment):
    attempt = start(ready)
    question = attempt["questions"][0]["id"]
    url = f"{ATTEMPT}{attempt['id']}/answers/"
    assert me.put(url, {"answers": [{"question_id": question, "selected_index": 4}]}, format="json").status_code == 400
    assert me.put(url, {"answers": [{"question_id": question, "selected_index": -1}]}, format="json").status_code == 400
    assert me.put(url, {"answers": []}, format="json").status_code == 400
    assert me.put(url, {"answers": [{"question_id": "not-a-uuid", "selected_index": 1}]}, format="json").status_code == 400
    elsewhere = AssessmentQuestion.objects.exclude(assessment_id=ready["id"]).first()
    assert elsewhere is None  # (only one assessment so far)
    second = make_assessment()
    foreign = AssessmentQuestion.objects.filter(assessment_id=second["id"]).first()
    assert me.put(url, {"answers": [{"question_id": str(foreign.pk), "selected_index": 1}]}, format="json").status_code == 400
    assert AttemptAnswer.objects.count() == 0


# --- submitting and scoring -------------------------------------------------------------------------------------------


def test_submitting_scores_the_sitting(me, ready, start, commit):
    attempt = start(ready)
    report = finish(me, attempt, commit, right=6, wrong=2)  # two questions left unanswered
    assert report["summary"] == {"total_questions": 10, "correct": 6, "incorrect": 2, "unanswered": 2, "marks": 6, "percentage": 60.0}
    assert report["auto_submitted"] is False and report["number"] == 1 and report["time_taken_seconds"] <= 5
    assert sum(s["total"] for s in report["skill_breakdown"]) == 10 and sum(s["correct"] for s in report["skill_breakdown"]) == 6
    row = me.get(BASE + "assessments/").json()["results"][0]
    assert (row["status"], row["attempts_count"], row["latest_score"], row["best_score"]) == ("completed", 1, 60.0, 60.0)


def test_the_example_in_the_brief_15_of_20_is_75_percent(me, make_assessment, start, commit):
    assessment = make_assessment(question_count=20)
    report = finish(me, start(assessment), commit, right=15, wrong=5)
    assert report["summary"]["percentage"] == 75.0 and report["summary"]["correct"] == 15 and report["summary"]["incorrect"] == 5


def test_a_perfect_and_an_empty_sitting(me, ready, start, commit):
    perfect = finish(me, start(ready), commit, right=10)
    assert perfect["summary"]["percentage"] == 100.0 and perfect["summary"]["unanswered"] == 0
    empty = finish(me, start(ready), commit)
    assert empty["summary"] == {"total_questions": 10, "correct": 0, "incorrect": 0, "unanswered": 10, "marks": 0, "percentage": 0.0}


def test_picks_sent_with_the_submit_are_kept(me, ready, start, commit):
    attempt = start(ready)
    keys = key_of(ready["id"])
    items = [{"question_id": q["id"], "selected_index": keys[q["position"]]} for q in attempt["questions"][:4]]
    with commit():
        report = submit(me, attempt, items).json()
    assert report["summary"]["correct"] == 4


def test_submitting_twice_returns_the_same_result_and_scores_once(me, ready, start, commit):
    attempt = start(ready)
    first = finish(me, attempt, commit, right=5)
    with commit():
        second = submit(me, attempt, [{"question_id": attempt["questions"][9]["id"], "selected_index": key_of(ready["id"])[10]}])
    assert second.status_code == 200 and second.json()["summary"] == first["summary"]  # late extra picks do not change a finished test


def test_a_finished_sitting_accepts_no_more_answers(me, ready, start, commit):
    attempt = start(ready)
    finish(me, attempt, commit, right=2)
    response = me.put(f"{ATTEMPT}{attempt['id']}/answers/", {"answers": [{"question_id": attempt["questions"][0]["id"], "selected_index": 0}]}, format="json")
    assert response.status_code == 409 and response.json()["code"] == "attempt_closed"


def test_the_finished_sitting_no_longer_carries_questions(me, ready, start, commit):
    attempt = start(ready)
    finish(me, attempt, commit, right=2)
    body = me.get(f"{ATTEMPT}{attempt['id']}/").json()
    assert body["status"] == "submitted" and body["questions"] == [] and body["remaining_seconds"] == 0


# --- the timer ----------------------------------------------------------------------------------------------------------


def test_when_the_time_runs_out_the_sitting_is_closed_with_the_answers_saved_so_far(me, ready, start, commit):
    attempt = start(ready)
    picks(me, attempt, right=5)
    age(attempt, started_minutes_ago=31, deadline_minutes_ago=11)  # the 20 minutes ended 11 minutes ago
    with commit():
        response = me.put(f"{ATTEMPT}{attempt['id']}/answers/", {"answers": [{"question_id": attempt["questions"][9]["id"], "selected_index": 0}]}, format="json")
    assert response.status_code == 409 and response.json()["code"] == "attempt_closed"
    stored = AssessmentAttempt.objects.get(pk=attempt["id"])
    assert stored.status == "submitted" and stored.auto_submitted is True
    assert (stored.correct_count, stored.unanswered_count, float(stored.percentage)) == (5, 5, 50.0)
    assert stored.time_taken_seconds == 20 * 60  # the full allowance, not the time since: it ended 11 minutes ago
    assert stored.submitted_at == stored.deadline


def test_the_late_answer_that_was_refused_is_not_scored(me, ready, start, commit):
    attempt = start(ready)
    age(attempt, started_minutes_ago=30, deadline_minutes_ago=10)
    with commit():
        me.put(f"{ATTEMPT}{attempt['id']}/answers/", {"answers": [{"question_id": attempt["questions"][0]["id"], "selected_index": key_of(ready["id"])[1]}]}, format="json")
    assert AssessmentAttempt.objects.get(pk=attempt["id"]).correct_count == 0


def test_opening_a_sitting_after_the_deadline_closes_and_scores_it(me, ready, start, commit):
    attempt = start(ready)
    picks(me, attempt, right=3)
    age(attempt, started_minutes_ago=40, deadline_minutes_ago=20)
    with commit():
        body = me.get(f"{ATTEMPT}{attempt['id']}/").json()
    assert body["status"] == "submitted" and body["questions"] == []
    report = me.get(f"{ATTEMPT}{attempt['id']}/report/").json()
    assert report["auto_submitted"] is True and report["summary"]["correct"] == 3


def test_a_submit_just_after_the_deadline_still_counts_its_picks_inside_the_allowance(me, ready, start, commit):
    attempt = start(ready)
    AssessmentAttempt.objects.filter(pk=attempt["id"]).update(
        started_at=timezone.now() - timedelta(minutes=20, seconds=2), deadline=timezone.now() - timedelta(seconds=2)
    )  # two seconds late: inside the 5-second network allowance
    keys = key_of(ready["id"])
    items = [{"question_id": q["id"], "selected_index": keys[q["position"]]} for q in attempt["questions"][:3]]
    with commit():
        report = submit(me, attempt, items).json()
    assert report["summary"]["correct"] == 3 and report["auto_submitted"] is True  # on time enough to count, but the time had run out


def test_a_submit_well_after_the_deadline_ignores_the_payload(me, ready, start, commit):
    attempt = start(ready)
    age(attempt, started_minutes_ago=40, deadline_minutes_ago=20)
    keys = key_of(ready["id"])
    items = [{"question_id": q["id"], "selected_index": keys[q["position"]]} for q in attempt["questions"]]
    with commit():
        report = submit(me, attempt, items).json()
    assert report["summary"]["correct"] == 0 and report["auto_submitted"] is True


def test_the_sweep_closes_sittings_that_were_abandoned(me, ready, start, commit):
    attempt = start(ready)
    picks(me, attempt, right=4)
    age(attempt, started_minutes_ago=60, deadline_minutes_ago=40)
    with commit():
        result = attempt_service.sweep()
    assert result["closed"] == 1
    stored = AssessmentAttempt.objects.get(pk=attempt["id"])
    assert stored.status == "submitted" and stored.auto_submitted and stored.correct_count == 4
    assert attempt_service.sweep()["closed"] == 0  # nothing left to close


def test_the_sweep_leaves_a_sitting_that_is_still_running(me, ready, start):
    attempt = start(ready)
    assert attempt_service.sweep()["closed"] == 0
    assert AssessmentAttempt.objects.get(pk=attempt["id"]).status == "in_progress"


def test_a_new_sitting_after_an_unseen_timeout_closes_the_old_one_first(me, ready, start, commit):
    old = start(ready)
    picks(me, old, right=2)
    age(old, started_minutes_ago=60, deadline_minutes_ago=40)
    with commit():
        new = me.post(f"{BASE}assessments/{ready['id']}/attempts/")
    assert new.status_code == 201 and new.json()["number"] == 2 and new.json()["id"] != old["id"]
    assert AssessmentAttempt.objects.get(pk=old["id"]).status == "submitted"


# --- retakes and comparison ---------------------------------------------------------------------------------------------


def test_a_retake_is_a_new_numbered_sitting_that_compares_with_the_last(me, ready, start, commit):
    first = finish(me, start(ready), commit, right=4, wrong=6)
    second_attempt = start(ready)
    assert second_attempt["number"] == 2
    second = finish(me, second_attempt, commit, right=7, wrong=3)
    assert first["previous_attempt"] is None
    assert second["previous_attempt"]["number"] == 1 and second["previous_attempt"]["percentage"] == 40.0 and second["previous_attempt"]["change"] == 30.0
    assert all(s["change"] is not None for s in second["skill_breakdown"])
    assert sum(s["change"] * s["total"] for s in second["skill_breakdown"]) > 0
    listing = me.get(f"{BASE}assessments/{ready['id']}/attempts/").json()
    assert [(a["number"], a["percentage"]) for a in listing] == [(1, 40.0), (2, 70.0)]
    detail = me.get(f"{BASE}assessments/{ready['id']}/").json()
    assert [a["number"] for a in detail["attempts"]] == [2, 1] and detail["attempts_count"] == 2
    assert (detail["latest_score"], detail["best_score"]) == (70.0, 70.0)


def test_only_finished_sittings_are_listed(me, ready, start, commit):
    finish(me, start(ready), commit, right=1)
    start(ready)  # a second one, still open
    assert len(me.get(f"{BASE}assessments/{ready['id']}/attempts/").json()) == 1
    row = me.get(BASE + "assessments/").json()["results"][0]
    assert row["status"] == "in_progress" and row["open_attempt_id"]


def test_the_history_of_all_sittings_can_be_filtered_by_assessment(me, ready, make_assessment, start, commit):
    other_assessment = make_assessment(title="Second test")
    finish(me, start(ready), commit, right=1)
    finish(me, start(other_assessment), commit, right=2)
    everything = me.get(ATTEMPT).json()
    assert everything["count"] == 2 and everything["results"][0]["assessment_title"] == "Second test"
    only = me.get(f"{ATTEMPT}?assessment={ready['id']}").json()
    assert only["count"] == 1 and only["results"][0]["assessment_id"] == ready["id"]
    assert me.get(f"{ATTEMPT}?assessment=nonsense").status_code == 400


# --- the report -----------------------------------------------------------------------------------------------------------


def test_the_report_reviews_every_question(me, ready, start, commit):
    attempt = start(ready)
    keys = key_of(ready["id"])
    explanations = {q.position: q.explanation for q in AssessmentQuestion.objects.filter(assessment_id=ready["id"])}
    report = finish(me, attempt, commit, right=3, wrong=2)
    review = report["questions"]
    assert len(review) == 10
    assert [q["result"] for q in review] == ["correct"] * 3 + ["incorrect"] * 2 + ["unanswered"] * 5
    for item in review:
        assert item["correct_index"] == keys[item["position"]] and item["explanation"] == explanations[item["position"]] and len(item["options"]) == 4
    assert review[0]["selected_index"] == review[0]["correct_index"]
    assert review[3]["selected_index"] != review[3]["correct_index"] and review[9]["selected_index"] is None


def test_the_report_has_the_summary_skills_levels_and_a_next_step(me, ready, start, commit):
    report = finish(me, start(ready), commit, right=9, wrong=1)
    assert report["title"] == ready["title"] and report["job_role"] == "Frontend Developer" and report["difficulty"] == "intermediate"
    assert report["summary"]["percentage"] == 90.0
    assert {s["skill"] for s in report["skill_breakdown"]} == {"React Hooks", "State Management", "Component Architecture"}
    assert report["skill_levels"]["strong"] and report["next_difficulty"] == "advanced" and "ready for more" in report["next_difficulty_reason"]
    assert me.get(f"{ATTEMPT}{report['id']}/report/").json()["summary"] == report["summary"]


def test_a_weak_result_points_to_an_easier_next_level(me, ready, start, commit):
    report = finish(me, start(ready), commit, right=2, wrong=8)
    assert report["next_difficulty"] == "beginner" and report["skill_levels"]["weak"]


# --- the AI insights ------------------------------------------------------------------------------------------------------

INSIGHTS = {
    "summary": "You know component structure well but state handling needs work.", "strengths": ["Component architecture"],
    "weaknesses": ["Global state"], "improvement_areas": ["Rendering performance"],
    "recommendations": [{"topic": "State Management", "study": "Reducers and context", "practice": "Build a cart with useReducer"}],
    "interview_focus": ["State management"],
}  # fmt: skip


def test_insights_arrive_after_the_numbers(me, ready, start, commit, fake_ai):
    attempt = start(ready)
    picks(me, attempt, right=4, wrong=6)
    fake_ai.queue_chat(INSIGHTS)
    with commit():
        report = submit(me, attempt).json()
    assert report["insights_status"] == "generating" and report["insights"] is None and report["summary"]["percentage"] == 40.0  # numbers first
    later = me.get(f"{ATTEMPT}{attempt['id']}/report/").json()
    assert later["insights_status"] == "ready" and later["insights"] == INSIGHTS


def test_the_model_is_told_the_result_but_not_who_the_candidate_is(me, ready, start, commit, fake_ai):
    attempt = start(ready)
    picks(me, attempt, right=4, wrong=6)
    fake_ai.queue_chat(INSIGHTS)
    with commit():
        submit(me, attempt)
    call = [c for c in fake_ai.calls if c["method"] == "chat"][-1]
    assert "<<<FACTS" in call["user"] and '"percentage": 40.0' in call["user"] and "missed_questions" in call["user"]
    assert "Sara" not in call["user"] and "sara@example.com" not in call["user"]
    assert "Do not recommend a difficulty" in call["system"]


def test_the_model_cannot_change_the_score(me, ready, start, commit, fake_ai):
    attempt = start(ready)
    picks(me, attempt, right=1, wrong=9)
    fake_ai.queue_chat({**INSIGHTS, "summary": "You scored 100% - perfect!"})
    with commit():
        report = submit(me, attempt).json()
    assert report["summary"]["percentage"] == 10.0
    assert AssessmentAttempt.objects.get(pk=attempt["id"]).percentage == 10


def test_when_the_ai_fails_the_report_still_has_all_the_numbers_and_can_be_retried(me, ready, start, commit, fake_ai):
    attempt = start(ready)
    picks(me, attempt, right=5, wrong=5)
    fake_ai.queue_chat(AIUnavailable("down"), AIUnavailable("down"))
    with commit():
        submit(me, attempt)
    report = me.get(f"{ATTEMPT}{attempt['id']}/report/").json()
    assert report["insights_status"] == "failed" and report["insights"] is None
    assert report["summary"]["percentage"] == 50.0 and len(report["questions"]) == 10 and report["skill_breakdown"]
    fake_ai.queue_chat(INSIGHTS)
    with commit():
        retry = me.post(f"{ATTEMPT}{attempt['id']}/insights/retry/")
    assert retry.status_code == 202
    assert me.get(f"{ATTEMPT}{attempt['id']}/report/").json()["insights"] == INSIGHTS


def test_retrying_insights_that_did_not_fail_is_refused(me, ready, start, commit):
    attempt = start(ready)
    finish(me, attempt, commit, right=5)
    response = me.post(f"{ATTEMPT}{attempt['id']}/insights/retry/")
    assert response.status_code == 409 and response.json()["code"] == "not_failed"


def test_stuck_insights_are_failed_by_the_sweep_so_they_can_be_retried(me, ready, start, settings):
    attempt = start(ready)
    submit(me, attempt)  # the after-commit job is not run here, so the insights stay pending
    AssessmentAttempt.objects.filter(pk=attempt["id"]).update(insights_started_at=timezone.now() - timedelta(minutes=settings.ASSESSMENT_STALE_MINUTES + 1))
    assert attempt_service.sweep()["insights_failed"] == 1
    assert me.get(f"{ATTEMPT}{attempt['id']}/report/").json()["insights_status"] == "failed"


# --- progress -------------------------------------------------------------------------------------------------------------


def test_progress_starts_empty(me):
    assert me.get(BASE + "assessments/progress/").json() == {
        "attempts": 0, "scores_over_time": [], "best_score": None, "latest_score": None, "average_score": None, "trend": None, "skills": [],
    }


def test_progress_follows_the_scores_and_each_skill(me, ready, start, commit):
    finish(me, start(ready), commit, right=3, wrong=7)
    finish(me, start(ready), commit, right=8, wrong=2)
    progress = me.get(BASE + "assessments/progress/").json()
    assert progress["attempts"] == 2 and [p["score"] for p in progress["scores_over_time"]] == [30.0, 80.0]
    assert (progress["best_score"], progress["latest_score"], progress["average_score"], progress["trend"]) == (80.0, 80.0, 55.0, None)  # a trend needs 4 sittings
    assert {s["skill"] for s in progress["skills"]} == {"React Hooks", "State Management", "Component Architecture"}
    assert all(s["attempts"] == 2 and s["change"] is not None and len(s["history"]) == 2 for s in progress["skills"])
    assert [s["average"] for s in progress["skills"]] == sorted(s["average"] for s in progress["skills"])  # weakest first


def test_progress_shows_a_trend_once_there_are_enough_sittings(me, ready, start, commit):
    for right in (2, 2, 2, 6, 7, 8):
        finish(me, start(ready), commit, right=right, wrong=10 - right)
    assert me.get(BASE + "assessments/progress/").json()["trend"] == "improving"


def test_progress_ignores_other_candidates_and_deleted_assessments(me, other, ready, start, commit, make_assessment):
    finish(me, start(ready), commit, right=5)
    assert other.get(BASE + "assessments/progress/").json()["attempts"] == 0
    me.delete(f"{BASE}assessments/{ready['id']}/")
    assert me.get(BASE + "assessments/progress/").json()["attempts"] == 0


# --- privacy and concurrency ------------------------------------------------------------------------------------------------


def test_another_candidate_cannot_touch_a_sitting(me, other, ready, start):
    attempt = start(ready)
    url = f"{ATTEMPT}{attempt['id']}/"
    question = attempt["questions"][0]["id"]
    assert other.get(url).status_code == 404
    assert other.put(url + "answers/", {"answers": [{"question_id": question, "selected_index": 0}]}, format="json").status_code == 404
    assert other.post(url + "submit/", {}, format="json").status_code == 404
    assert other.get(url + "report/").status_code == 404
    assert other.post(url + "insights/retry/").status_code == 404
    assert AssessmentAttempt.objects.get(pk=attempt["id"]).status == "in_progress"


def test_only_one_sitting_can_be_open_per_assessment(ready, candidate):
    now = timezone.now()
    AssessmentAttempt.objects.create(assessment_id=ready["id"], number=1, started_at=now, deadline=now + timedelta(minutes=5))
    from django.db import IntegrityError, transaction

    with transaction.atomic():
        try:
            AssessmentAttempt.objects.create(assessment_id=ready["id"], number=2, started_at=now, deadline=now + timedelta(minutes=5))
        except IntegrityError as exc:
            assert "attempt_one_open_per_assessment" in str(exc)
        else:
            raise AssertionError("two open sittings were allowed")


def test_the_database_refuses_an_impossible_answer_key(ready):
    from django.db import IntegrityError, transaction

    question = AssessmentQuestion.objects.filter(assessment_id=ready["id"]).first()
    question.correct_index = 4
    with transaction.atomic():
        try:
            question.save()
        except IntegrityError:
            pass
        else:
            raise AssertionError("a correct_index of 4 was stored")


def test_assessments_with_a_different_size_and_duration_keep_their_own_settings(me, make_assessment, start):
    short = make_assessment(question_count=5, duration_minutes=10)
    long = make_assessment(question_count=12, duration_minutes=45)
    first, second = start(short), start(long)
    assert (first["total_questions"], first["duration_minutes"]) == (5, 10) and (second["total_questions"], second["duration_minutes"]) == (12, 45)
