"""Sitting a challenge: the timer, saving, running, submitting, grading, the report, the AI review, history, and the hidden tests staying hidden."""
from datetime import timedelta

import pytest
from django.utils import timezone

from apps.Module5_Foundation.ai.errors import AIUnavailable

from ..execution.fake import FakeExecutor
from ..models import CodingAttempt, CodingChallenge, CodingRun
from ..services import attempts as attempt_service
from ..services import insights as insights_service
from .conftest import FORM, SUM_CORRECT, SUM_REFERENCE, SUM_TWO_ONLY, expire, walk
from .conftest import problem as make_problem

pytestmark = pytest.mark.django_db
CHALLENGES = "/api/candidate/coding/challenges/"
ATTEMPTS = "/api/candidate/coding/attempts/"

REVIEW = {
    "summary": "Your solution reads all the numbers and sums them.", "correctness": "Everything passes.",
    "complexity": {"time": "O(n)", "space": "O(n)", "comment": "Appropriate for the input size."},
    "code_quality": {"rating": "good", "notes": ["Clear names."]}, "strengths": ["Handles any count"], "weaknesses": [],
    "optimizations": ["Sum while reading to avoid the list"], "best_practices": ["Add a docstring"],
    "alternative_solutions": [{"title": "Generator", "description": "Use sum with a generator.", "code": "print(sum(map(int, data)))"}],
    "improvement_areas": [], "next_steps": ["Try a harder problem"],
}  # fmt: skip

HIDDEN_MARKERS = ["100 200 300", "9 9 9 9", "three numbers", "four numbers", "int(x) for x in sys.stdin"]  # hidden inputs, hidden notes, the reference solution


def save(client, attempt, code):
    return client.put(f"{ATTEMPTS}{attempt['id']}/code/", {"code": code}, format="json")


def run(client, attempt, code, **extra):
    return client.post(f"{ATTEMPTS}{attempt['id']}/run/", {"code": code, **extra}, format="json")


# --- starting and the timer ---------------------------------------------------------------------------------------------


def test_a_sitting_starts_the_clock_now_and_carries_the_visible_tests_only(me, ready, start):
    before = timezone.now()
    created = me.post(f"{CHALLENGES}{ready['id']}/attempts/")
    assert created.status_code == 201
    attempt = created.json()
    assert attempt["number"] == 1 and attempt["status"] == "in_progress" and attempt["duration_minutes"] == 15
    assert 14 * 60 <= attempt["remaining_seconds"] <= 15 * 60
    assert attempt["code"].startswith("import sys")  # the starting code
    problem = attempt["problem"]
    assert problem["title"] == "Sum of numbers" and problem["language"] == "python" and problem["editor"] == "python"
    assert [t["input"].strip() for t in problem["visible_tests"]] == ["1 2", "5 7"] and problem["hidden_tests_count"] == 5
    assert before <= timezone.now()


def test_nothing_secret_is_in_anything_sent_during_a_sitting(me, ready, start):
    attempt = start(ready)
    sent = [attempt, me.get(f"{ATTEMPTS}{attempt['id']}/").json(), save(me, attempt, "print(1)\n").json(), run(me, attempt, SUM_CORRECT).json()]
    sent.append(run(me, attempt, "print(1)", stdin="x").json())
    for body in sent:
        text = list(walk(body))
        for marker in HIDDEN_MARKERS:
            assert not any(marker in item for item in text), (marker, body)
        assert not {"reference_solution", "hidden_tests", "is_visible"} & set(text)


def test_starting_again_resumes_the_open_sitting(me, ready, start):
    first = start(ready)
    again = me.post(f"{CHALLENGES}{ready['id']}/attempts/")
    assert again.status_code == 200 and again.json()["id"] == first["id"]
    assert CodingAttempt.objects.count() == 1


def test_a_challenge_that_is_not_ready_cannot_be_started(me, candidate):
    pending = CodingChallenge.objects.create(owner=candidate, language="python", difficulty="beginner", kind="mixed", duration_minutes=10)
    response = me.post(f"{CHALLENGES}{pending.pk}/attempts/")
    assert response.status_code == 409 and response.json()["code"] == "challenge_not_ready"


def test_the_deadline_is_fixed_at_the_start_not_when_the_problem_was_written(me, ready):
    CodingChallenge.objects.filter(pk=ready["id"]).update(generated_at=timezone.now() - timedelta(days=2))
    attempt = me.post(f"{CHALLENGES}{ready['id']}/attempts/").json()
    assert attempt["remaining_seconds"] > 14 * 60


def test_time_running_out_closes_the_sitting_with_the_code_saved_so_far(me, ready, start, commit):
    attempt = start(ready)
    save(me, attempt, SUM_CORRECT)
    expire(attempt["id"])
    with commit():
        seen = me.get(f"{ATTEMPTS}{attempt['id']}/").json()
    assert seen["status"] == "submitted" and seen["problem"] is None and seen["remaining_seconds"] == 0
    report = me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()
    assert report["auto_submitted"] is True and report["grading_status"] == "graded" and report["summary"]["percentage"] == 100.0
    assert report["time_taken_seconds"] <= 15 * 60


def test_late_saves_and_runs_are_refused_after_the_allowance(me, ready, start):
    attempt = start(ready)
    expire(attempt["id"])
    for response in (save(me, attempt, "x = 1"), run(me, attempt, "print(1)")):
        assert response.status_code == 409 and response.json()["code"] == "attempt_closed"
    assert CodingAttempt.objects.get(pk=attempt["id"]).status == "submitted"


def test_a_save_just_after_the_deadline_still_counts(me, ready, start):
    attempt = start(ready)
    past = timezone.now() - timedelta(seconds=2)
    CodingAttempt.objects.filter(pk=attempt["id"]).update(deadline=past)
    assert save(me, attempt, "print('late but in time')\n").status_code == 200


def test_the_sweep_closes_sittings_nobody_looked_at(me, ready, start):
    attempt = start(ready)
    expire(attempt["id"])
    assert attempt_service.sweep()["closed"] == 1
    row = CodingAttempt.objects.get(pk=attempt["id"])
    assert row.status == "submitted" and row.auto_submitted and row.grading_status == "grading"


def test_a_new_sitting_closes_an_expired_one_first(me, ready, start):
    first = start(ready)
    expire(first["id"])
    second = me.post(f"{CHALLENGES}{ready['id']}/attempts/")
    assert second.status_code == 201 and second.json()["number"] == 2
    assert CodingAttempt.objects.get(pk=first["id"]).auto_submitted is True


# --- saving and running ---------------------------------------------------------------------------------------------------


def test_the_code_is_saved_as_the_candidate_types(me, ready, start):
    attempt = start(ready)
    response = save(me, attempt, "print('draft')\n")
    assert response.status_code == 200 and response.json()["remaining_seconds"] > 0
    assert me.get(f"{ATTEMPTS}{attempt['id']}/").json()["code"] == "print('draft')\n"
    assert save(me, attempt, "").status_code == 200  # clearing the editor is allowed
    assert save(me, attempt, "x" * 70000).status_code == 400


def test_running_shows_each_visible_test_with_the_expected_and_the_actual_output(me, ready, start):
    attempt = start(ready)
    good = run(me, attempt, SUM_CORRECT).json()
    assert good["kind"] == "tests" and good["passed"] == 2 and good["total"] == 2 and good["outcome"] == "passed"
    first = good["results"][0]
    assert first["status"] == "passed" and first["input"].strip() == "1 2" and first["expected_output"] == "3" and first["actual"].strip() == "3"
    wrong = run(me, attempt, "print(0)\n").json()
    assert wrong["passed"] == 0 and wrong["outcome"] == "failed"
    assert wrong["results"][0]["status"] == "failed" and wrong["results"][0]["actual"].strip() == "0" and wrong["results"][0]["expected_output"] == "3"


def test_runtime_errors_show_the_error_and_compile_errors_every_test(me, make_challenge, start):
    attempt = start(make_challenge())
    crashed = run(me, attempt, "print(1 / 0)\n").json()
    assert crashed["outcome"] == "error" and "ZeroDivisionError" in crashed["results"][0]["error"]
    cpp = start(make_challenge(data=make_problem(starter_code="int main() { return 0; }\n"), language="cpp"))
    broken = run(me, cpp, "int main( {").json()
    assert broken["outcome"] == "compile_error" and all(r["status"] == "compile_error" and r["error"] for r in broken["results"])


def test_an_endless_loop_is_a_timeout_not_a_hang(me, ready, start, settings):
    settings.CODING_TIME_LIMIT_SECONDS = 1
    attempt = start(ready)
    result = run(me, attempt, "while True:\n    pass\n").json()
    assert result["outcome"] == "timeout" and result["results"][0]["status"] == "timeout"


def test_the_candidate_can_run_the_code_on_their_own_input(me, ready, start):
    attempt = start(ready)
    result = run(me, attempt, SUM_CORRECT, stdin="10 20 30\n").json()
    assert result["kind"] == "custom" and result["custom"]["status"] == "ok" and result["custom"]["stdout"].strip() == "60"
    assert "results" not in result or not result.get("results")


def test_runs_are_counted_recorded_and_limited(me, ready, start, settings):
    settings.CODING_MAX_RUNS = 2
    attempt = start(ready)
    assert run(me, attempt, SUM_CORRECT).json()["runs_left"] == 1
    assert run(me, attempt, "print(1)", stdin="").json()["runs_left"] == 0
    blocked = run(me, attempt, SUM_CORRECT)
    assert blocked.status_code == 409 and blocked.json()["code"] == "run_limit"
    assert CodingRun.objects.filter(attempt_id=attempt["id"]).count() == 2
    assert CodingAttempt.objects.get(pk=attempt["id"]).runs_count == 2


def test_running_keeps_the_code_as_the_saved_code(me, ready, start):
    attempt = start(ready)
    run(me, attempt, "print('from run')\n")
    assert me.get(f"{ATTEMPTS}{attempt['id']}/").json()["code"] == "print('from run')\n"


def test_when_nothing_can_run_code_the_run_fails_politely_and_is_not_counted(me, ready, start, settings):
    attempt = start(ready)
    settings.CODE_EXEC_BACKEND = "fake"
    FakeExecutor.unavailable = "execution_unavailable"
    response = run(me, attempt, SUM_CORRECT)
    assert response.status_code == 503 and response.json()["code"] == "execution_unavailable"
    assert CodingAttempt.objects.get(pk=attempt["id"]).runs_count == 0


def test_hidden_tests_are_never_run_by_the_run_button(me, ready, start, settings):
    settings.CODE_EXEC_BACKEND = "fake"
    from ..execution import base

    FakeExecutor.handler = lambda language, source, stdin, context: base.ExecResult(base.OK, stdout="3")
    attempt = start(ready)
    run(me, attempt, "x")
    assert len(FakeExecutor.calls) == 2  # the two visible tests, nothing else


# --- submitting and grading ------------------------------------------------------------------------------------------------


def submit(client, attempt, commit, code=None):
    with commit():
        return client.post(f"{ATTEMPTS}{attempt['id']}/submit/", {} if code is None else {"code": code}, format="json")


def test_a_correct_solution_passes_every_test_and_scores_100(me, ready, start, commit, fake_ai):
    attempt = start(ready)
    fake_ai.queue_chat(REVIEW)
    submit(me, attempt, commit, SUM_CORRECT)
    report = me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()
    assert report["grading_status"] == "graded" and report["code"] == SUM_CORRECT
    assert report["summary"] == {
        "tests_total": 7, "tests_passed": 7, "tests_failed": 0, "percentage": 100.0, "visible_passed": 2, "visible_total": 2,
        "hidden_passed": 5, "hidden_total": 5,
    }  # fmt: skip
    assert all(t["status"] == "passed" for t in report["tests"]) and len(report["tests"]) == 7
    assert report["performance"]["rating"] in ("fast", "acceptable") and report["performance"]["max_time_ms"] >= 0
    assert report["next_difficulty"] == "advanced" and "100%" in report["next_difficulty_reason"]
    assert report["insights_status"] == "ready" and report["insights"] == REVIEW


def test_a_partly_working_solution_gets_a_proportional_score_and_a_reason_for_each_failure(me, ready, start, commit):
    attempt = start(ready)
    submit(me, attempt, commit, SUM_TWO_ONLY)
    report = me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()
    assert report["summary"]["tests_passed"] == 4 and report["summary"]["percentage"] == 57.14
    by_position = {t["position"]: t for t in report["tests"]}
    assert by_position[1]["status"] == "passed" and by_position[5]["status"] == "error"  # the three-number test crashed
    assert report["next_difficulty"] == "intermediate"


def test_hidden_tests_show_only_a_verdict_and_never_their_data(me, ready, start, commit):
    attempt = start(ready)
    report = submit(me, attempt, commit, SUM_TWO_ONLY).json()
    report = me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()
    hidden = [t for t in report["tests"] if not t["visible"]]
    assert len(hidden) == 5
    for test in hidden:
        assert set(test) == {"id", "position", "visible", "status", "time_ms", "memory_kb"}
    for marker in HIDDEN_MARKERS:
        assert not any(marker in item for item in walk(report)), marker
    visible = [t for t in report["tests"] if t["visible"]]
    assert all({"input", "expected_output", "actual_output", "error", "note"} <= set(t) for t in visible)


def test_the_stored_result_keeps_no_output_of_hidden_tests(me, ready, start, commit):
    attempt = start(ready)
    submit(me, attempt, commit, SUM_TWO_ONLY)
    stored = CodingAttempt.objects.get(pk=attempt["id"]).results
    assert all(r["actual"] == "" and r["error"] == "" for r in stored if not r["visible"])
    assert any(r["error"] for r in stored if r["visible"]) is False  # both visible tests passed


def test_a_program_that_does_not_compile_fails_every_test_and_shows_the_compiler_message(me, make_challenge, start, commit):
    attempt = start(make_challenge(data=make_problem(starter_code="int main() { return 0; }\n"), language="cpp"))
    submit(me, attempt, commit, "int main( {")
    report = me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()
    assert report["summary"]["percentage"] == 0.0 and {t["status"] for t in report["tests"]} == {"compile_error"}
    assert "error" in report["compile_error"] and report["performance"] is None


def test_code_that_is_too_slow_times_out_on_the_tests(me, ready, start, commit, settings):
    settings.CODING_TIME_LIMIT_SECONDS = 1
    attempt = start(ready)
    submit(me, attempt, commit, "while True:\n    pass\n")
    report = me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()
    assert {t["status"] for t in report["tests"]} == {"timeout"} and report["performance"]["rating"] == "too_slow"


def test_an_empty_submission_scores_zero_without_running_anything(me, ready, start, commit, settings):
    settings.CODE_EXEC_BACKEND = "fake"  # nothing may be executed for an empty editor
    attempt = start(ready)
    submit(me, attempt, commit, "   \n")
    report = me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()
    assert report["summary"]["percentage"] == 0.0 and report["summary"]["tests_total"] == 7 and FakeExecutor.calls == []


def test_the_submit_uses_the_saved_code_when_none_is_sent(me, ready, start, commit):
    attempt = start(ready)
    save(me, attempt, SUM_CORRECT)
    submit(me, attempt, commit)
    assert me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()["summary"]["percentage"] == 100.0


def test_submitting_twice_returns_the_same_report_and_grades_once(me, ready, start, commit):
    attempt = start(ready)
    first = submit(me, attempt, commit, SUM_CORRECT).json()
    second = submit(me, attempt, commit, "print('changed my mind')").json()
    assert second["code"] == SUM_CORRECT and first["id"] == second["id"]
    assert CodingAttempt.objects.get(pk=attempt["id"]).percentage == 100


def test_the_report_waits_for_the_submission(me, ready, start):
    attempt = start(ready)
    response = me.get(f"{ATTEMPTS}{attempt['id']}/report/")
    assert response.status_code == 409 and response.json()["code"] == "attempt_in_progress"


def test_nothing_changes_after_submission(me, ready, start, commit):
    attempt = start(ready)
    submit(me, attempt, commit, SUM_CORRECT)
    assert save(me, attempt, "x = 1").status_code == 409
    assert run(me, attempt, "x = 1").status_code == 409
    seen = me.get(f"{ATTEMPTS}{attempt['id']}/").json()
    assert seen["status"] == "submitted" and seen["problem"] is None


def test_the_score_is_computed_from_the_tests_and_cannot_be_moved_by_the_model(me, ready, start, commit, fake_ai):
    attempt = start(ready)
    fake_ai.queue_chat({**REVIEW, "summary": "Perfect, 100%!", "correctness": "All tests passed."})
    submit(me, attempt, commit, "print(-1)\n")
    report = me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()
    assert report["summary"]["percentage"] == 0.0 and report["summary"]["tests_passed"] == 0
    assert CodingAttempt.objects.get(pk=attempt["id"]).percentage == 0


# --- grading failures -------------------------------------------------------------------------------------------------------


def test_when_the_sandbox_is_down_at_grading_time_the_attempt_can_be_graded_again(me, ready, start, commit, settings):
    attempt = start(ready)
    save(me, attempt, SUM_CORRECT)
    settings.CODE_EXEC_BACKEND = "fake"
    FakeExecutor.unavailable = "execution_unavailable"
    submit(me, attempt, commit)
    report = me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()
    assert report["grading_status"] == "failed" and report["grading_error"] == "execution_unavailable" and report["summary"] is None and report["tests"] == []
    settings.CODE_EXEC_BACKEND = "local"
    with commit():
        retried = me.post(f"{ATTEMPTS}{attempt['id']}/grading/retry/")
    assert retried.status_code == 202
    assert me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()["summary"]["percentage"] == 100.0


def test_a_grading_that_did_not_fail_cannot_be_retried(me, ready, start, commit):
    attempt = start(ready)
    submit(me, attempt, commit, SUM_CORRECT)
    response = me.post(f"{ATTEMPTS}{attempt['id']}/grading/retry/")
    assert response.status_code == 409 and response.json()["code"] == "not_failed"


def test_stuck_grading_is_failed_by_the_sweep_so_it_can_be_retried(me, ready, start, settings):
    attempt = start(ready)
    me.post(f"{ATTEMPTS}{attempt['id']}/submit/", {"code": SUM_CORRECT}, format="json")  # the job is not run: it stays pending
    assert CodingAttempt.objects.get(pk=attempt["id"]).grading_status == "grading"
    CodingAttempt.objects.filter(pk=attempt["id"]).update(grading_started_at=timezone.now() - timedelta(minutes=settings.CODING_STALE_MINUTES + 1))
    assert attempt_service.sweep()["grading_failed"] == 1
    assert me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()["grading_error"] == "grading_timeout"


# --- the AI review ----------------------------------------------------------------------------------------------------------


def test_the_review_arrives_after_the_score(me, ready, start, commit, fake_ai):
    attempt = start(ready)
    fake_ai.queue_chat(REVIEW)
    with commit():
        first = me.post(f"{ATTEMPTS}{attempt['id']}/submit/", {"code": SUM_CORRECT}, format="json").json()
    assert first["grading_status"] == "grading" and first["summary"] is None  # the submit answers at once, before the tests have run
    later = me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()
    assert later["summary"]["percentage"] == 100.0 and later["insights"] == REVIEW


def test_the_model_sees_the_code_and_the_results_but_no_hidden_inputs_and_no_identity(me, ready, start, commit, fake_ai):
    attempt = start(ready)
    fake_ai.queue_chat(REVIEW)
    submit(me, attempt, commit, SUM_TWO_ONLY)
    call = [c for c in fake_ai.calls if c["method"] == "chat"][-1]
    assert "<<<FACTS" in call["user"] and "a, b = map(int" in call["user"] and "tests_passed" in call["user"]
    assert "100 200 300" not in call["user"] and "9 9 9 9" not in call["user"]
    assert "Sara" not in call["user"] and "sara@example.com" not in call["user"]
    assert "Never dispute" in call["system"]


def test_the_facts_list_visible_failures_with_detail_and_hidden_ones_as_counts(me, ready, start, commit):
    attempt = start(ready)
    submit(me, attempt, commit, "print(-1)\n")
    facts = insights_service.facts(CodingAttempt.objects.select_related("challenge").get(pk=attempt["id"]))
    assert facts["tests_passed"] == 0 and len(facts["visible_tests_not_passed"]) == 2
    assert facts["visible_tests_not_passed"][0]["expected"] == "3" and facts["visible_tests_not_passed"][0]["printed"].strip() == "-1"
    assert facts["hidden_tests"] == {"total": 5, "passed": 0, "statuses": ["failed"]}
    assert facts["reference_solution"].startswith("import sys")


def test_when_the_ai_fails_the_report_keeps_the_score_and_the_review_can_be_retried(me, ready, start, commit, fake_ai):
    attempt = start(ready)
    fake_ai.queue_chat(AIUnavailable("down"), AIUnavailable("down"))
    submit(me, attempt, commit, SUM_CORRECT)
    report = me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()
    assert report["insights_status"] == "failed" and report["insights"] is None and report["summary"]["percentage"] == 100.0
    fake_ai.queue_chat(REVIEW)
    with commit():
        retry = me.post(f"{ATTEMPTS}{attempt['id']}/insights/retry/")
    assert retry.status_code == 202
    assert me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()["insights"] == REVIEW


def test_a_review_that_did_not_fail_cannot_be_retried(me, ready, start, commit, fake_ai):
    attempt = start(ready)
    fake_ai.queue_chat(REVIEW)
    submit(me, attempt, commit, SUM_CORRECT)
    assert me.post(f"{ATTEMPTS}{attempt['id']}/insights/retry/").status_code == 409


def test_stuck_reviews_are_failed_by_the_sweep(me, ready, start, commit, settings, fake_ai):
    attempt = start(ready)
    fake_ai.queue_chat(REVIEW)
    submit(me, attempt, commit, SUM_CORRECT)
    CodingAttempt.objects.filter(pk=attempt["id"]).update(insights_status="generating", insights_started_at=timezone.now() - timedelta(minutes=settings.CODING_STALE_MINUTES + 1))
    assert attempt_service.sweep()["insights_failed"] == 1


# --- history, comparison, progress -------------------------------------------------------------------------------------------


def test_a_retake_is_a_new_numbered_sitting_that_compares_with_the_one_before(me, ready, start, commit, fake_ai):
    first = start(ready)
    submit(me, first, commit, SUM_TWO_ONLY)
    second = start(ready)
    assert second["number"] == 2 and second["id"] != first["id"]
    submit(me, second, commit, SUM_CORRECT)
    report = me.get(f"{ATTEMPTS}{second['id']}/report/").json()
    assert report["previous_attempt"]["number"] == 1 and report["previous_attempt"]["percentage"] == 57.14 and report["previous_attempt"]["change"] == 42.86
    detail = me.get(f"{CHALLENGES}{ready['id']}/").json()
    assert detail["status"] == "completed" and detail["attempts_count"] == 2 and detail["latest_score"] == 100.0 and detail["best_score"] == 100.0
    assert [a["number"] for a in detail["attempts"]] == [2, 1]
    assert [a["number"] for a in me.get(f"{CHALLENGES}{ready['id']}/attempts/").json()] == [1, 2]


def test_the_history_lists_every_finished_sitting_and_can_be_filtered(me, ready, start, commit, make_challenge):
    one = start(ready)
    submit(me, one, commit, SUM_CORRECT)
    CodingChallenge.objects.filter(pk=ready["id"]).update(language="javascript")
    open_one = make_challenge()
    start(open_one)  # an open sitting is not history
    listed = me.get(ATTEMPTS).json()
    assert listed["count"] == 1 and listed["results"][0]["id"] == one["id"] and listed["results"][0]["percentage"] == 100.0
    assert listed["results"][0]["title"] == "Sum of numbers" and listed["results"][0]["runs_count"] == 0
    assert me.get(ATTEMPTS, {"challenge": ready["id"]}).json()["count"] == 1
    assert me.get(ATTEMPTS, {"challenge": open_one["id"]}).json()["count"] == 0
    assert me.get(ATTEMPTS, {"language": "javascript"}).json()["count"] == 1
    assert me.get(ATTEMPTS, {"language": "python"}).json()["count"] == 0
    assert me.get(ATTEMPTS, {"challenge": "nope"}).status_code == 400


def test_the_report_lists_every_run_in_order(me, ready, start, commit):
    attempt = start(ready)
    run(me, attempt, "print(0)\n")
    run(me, attempt, SUM_CORRECT)
    run(me, attempt, SUM_CORRECT, stdin="1 1")
    submit(me, attempt, commit, SUM_CORRECT)
    report = me.get(f"{ATTEMPTS}{attempt['id']}/report/").json()
    assert report["runs_count"] == 3
    assert [(r["kind"], r["outcome"], r["passed"], r["total"]) for r in report["runs"]] == [("tests", "failed", 0, 2), ("tests", "passed", 2, 2), ("custom", "passed", 0, 0)]


def test_progress_is_computed_across_sittings_with_a_trend(me, candidate):
    empty = me.get("/api/candidate/coding/progress/").json()
    assert empty["attempts"] == 0 and empty["trend"] is None and empty["languages"] == []
    challenge = CodingChallenge.objects.create(owner=candidate, language="python", difficulty="beginner", kind="mixed", duration_minutes=10, generation_status="ready", title="T")
    now = timezone.now()
    for number, score in enumerate([20, 20, 20, 60, 70, 80], start=1):
        CodingAttempt.objects.create(
            challenge=challenge, number=number, status="submitted", started_at=now, deadline=now, submitted_at=now + timedelta(minutes=number),
            grading_status="graded", tests_total=10, tests_passed=score // 10, percentage=score,
        )
    body = me.get("/api/candidate/coding/progress/").json()
    assert body["attempts"] == 6 and body["best_score"] == 80 and body["latest_score"] == 80 and body["average_score"] == 45
    assert body["trend"] == "improving" and [p["score"] for p in body["scores_over_time"]] == [20, 20, 20, 60, 70, 80]
    assert body["languages"] == [{"language": "python", "attempts": 6, "average": 45.0, "best": 80.0, "latest": 80.0}]


@pytest.mark.parametrize("difficulty, percentage, expected", [("beginner", 100, "intermediate"), ("advanced", 100, "advanced"), ("intermediate", 39.99, "beginner"), ("beginner", 10, "beginner"), ("intermediate", 40, "intermediate"), ("intermediate", 79.99, "intermediate"), ("intermediate", 80, "advanced")])
def test_the_next_difficulty_is_decided_by_fixed_thresholds(difficulty, percentage, expected):
    from ..services import history

    assert history.next_difficulty(difficulty, percentage) == expected


# --- ownership ---------------------------------------------------------------------------------------------------------------


def test_nobody_else_can_touch_a_sitting(me, other, ready, start, commit):
    attempt = start(ready)
    for response in (
        other.get(f"{ATTEMPTS}{attempt['id']}/"), save(other, attempt, "x"), run(other, attempt, "x"),
        other.post(f"{ATTEMPTS}{attempt['id']}/submit/", {}, format="json"), other.get(f"{ATTEMPTS}{attempt['id']}/report/"),
        other.post(f"{ATTEMPTS}{attempt['id']}/grading/retry/"), other.post(f"{ATTEMPTS}{attempt['id']}/insights/retry/"),
    ):
        assert response.status_code == 404
    assert other.get(ATTEMPTS).json()["count"] == 0
    assert CodingAttempt.objects.get(pk=attempt["id"]).status == "in_progress"
