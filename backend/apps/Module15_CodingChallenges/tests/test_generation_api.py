"""Writing a challenge: the form, the model's problem and how it is checked, limits, failures, retry and delete."""
from datetime import timedelta

import pytest
from django.utils import timezone

from apps.Module5_Foundation.ai.providers.fake import FakeProvider

from ..execution import base
from ..execution.fake import FakeExecutor
from ..models import CodingChallenge, CodingTestCase, GenerationStatus
from ..services import generation, problem
from .conftest import FORM, SUM_REFERENCE, SQL_SCHEMA, challenge_row, sql_problem, sum_tests
from .conftest import problem as make_problem

pytestmark = pytest.mark.django_db
URL = "/api/candidate/coding/challenges/"


def create(client, commit, data=None, **over):
    if data is not None:
        FakeProvider.queue_chat(data)
    with commit():
        return client.post(URL, {**FORM, **over}, format="json")


# --- the form -------------------------------------------------------------------------------------------------------


def test_a_challenge_is_created_written_in_the_background_and_becomes_ready(me, commit):
    response = create(me, commit, make_problem(), topic="  sums   and loops ", notes="keep it short")
    assert response.status_code == 201
    created = response.json()
    assert created["generation_status"] == "generating" or created["generation_status"] == "ready"  # the task ran inline after the commit
    detail = me.get(f"{URL}{created['id']}/").json()
    assert detail["generation_status"] == "ready" and detail["status"] == "not_started"
    assert detail["title"] == "Sum of numbers" and detail["tests_count"] == 7 and detail["topic"] == "sums and loops"
    assert detail["language"] == "python" and detail["duration_minutes"] == 15 and detail["attempts"] == []


def test_the_form_is_validated(me):
    assert me.post(URL, {**FORM, "language": "cobol"}, format="json").status_code == 400
    assert me.post(URL, {**FORM, "difficulty": "mixed"}, format="json").status_code == 400
    assert me.post(URL, {**FORM, "duration_minutes": 2}, format="json").status_code == 400
    assert me.post(URL, {**FORM, "duration_minutes": 500}, format="json").status_code == 400
    assert me.post(URL, {**FORM, "kind": "database"}, format="json").status_code == 400  # database problems are SQL
    assert me.post(URL, {**FORM, "language": "sql", "kind": "algorithm"}, format="json").status_code == 400
    assert me.post(URL, {**FORM, "topic": "x" * 121}, format="json").status_code == 400
    assert CodingChallenge.objects.count() == 0


def test_sql_is_always_a_database_problem(me, commit):
    response = create(me, commit, sql_problem(), language="sql", kind="mixed")
    assert response.status_code == 201
    assert response.json()["kind"] == "database"


def test_the_five_minute_options_and_the_bounds_are_accepted(me, commit):
    for minutes in (5, 10, 15, 20, 60):
        FakeProvider.reset()
        CodingChallenge.objects.all().delete()
        assert create(me, commit, make_problem(), duration_minutes=minutes).status_code == 201


def test_only_candidates_can_use_it(client, user_factory, auth_client):
    assert client.get(URL).status_code == 401
    company = auth_client(user_factory(role="company_admin", email="boss@example.com"))
    assert company.get(URL).status_code == 403
    assert company.post(URL, FORM, format="json").status_code == 403


# --- what the problem must be -----------------------------------------------------------------------------------------


def test_the_expected_outputs_are_the_reference_solutions_not_the_models(me, commit):
    tests = sum_tests()
    tests[3]["expected_output"] = "999"  # the model got one wrong: that test must not survive
    detail = me.get(f"{URL}{create(me, commit, make_problem(tests=tests)).json()['id']}/").json()
    assert detail["generation_status"] == "ready" and detail["tests_count"] == 6
    stored = {t.input.strip(): t.expected_output for t in CodingTestCase.objects.all()}
    assert "-3 3" not in stored and stored["1 2"] == "3" and stored["9 9 9 9"] == "36"


def test_two_to_three_tests_are_visible_and_at_least_two_are_hidden(me, commit):
    tests = [{**t, "visible": True} for t in sum_tests()]  # the model marked every test visible
    create(me, commit, make_problem(tests=tests))
    stored = list(CodingTestCase.objects.order_by("position"))
    assert [t.is_visible for t in stored] == [True, True, True, False, False, False, False]
    assert [t.position for t in stored] == list(range(1, 8))


def test_duplicate_inputs_and_tests_a_silent_program_would_pass_are_dropped(me, commit):
    tests = sum_tests() + [{"input": "1 2  \n", "expected_output": "3", "visible": False}]  # the same input again
    tests += [{"input": "\n", "expected_output": "", "visible": False}]  # the reference prints "0" here, so the claim is wrong
    create(me, commit, make_problem(tests=tests))
    assert CodingTestCase.objects.count() == 7


def test_a_reference_that_crashes_on_a_test_drops_that_test(me, commit):
    tests = sum_tests() + [{"input": "one two\n", "expected_output": "3", "visible": False}]
    create(me, commit, make_problem(tests=tests))
    assert CodingTestCase.objects.count() == 7


@pytest.mark.parametrize(
    "mutation",
    [
        {"tests": sum_tests()[:4]},  # too few tests
        {"reference_solution": "print(1 / 0)\n"},  # the reference cannot answer anything
        {"reference_solution": "print(12345)\n"},  # it disagrees with every expectation
        {"title": ""},
        {"statement": "  "},
        {"starter_code": SUM_REFERENCE},  # the starting code already solves it
    ],
)
def test_an_unusable_problem_fails_after_the_rounds_are_spent(me, commit, mutation, settings):
    settings.CODING_MAX_ROUNDS = 2
    for _ in range(2):
        FakeProvider.queue_chat(make_problem(**mutation))
    detail = me.get(f"{URL}{create(me, commit).json()['id']}/").json()
    assert detail["generation_status"] == "failed" and detail["generation_error"] == "invalid_problem"
    assert CodingTestCase.objects.count() == 0


def test_a_bad_first_problem_is_replaced_by_a_good_second_one(me, commit):
    FakeProvider.queue_chat(make_problem(tests=sum_tests()[:3]))
    detail = me.get(f"{URL}{create(me, commit, make_problem()).json()['id']}/").json()
    assert detail["generation_status"] == "ready"


def test_the_model_reply_must_follow_the_schema(me, commit, settings):
    settings.CODING_MAX_ROUNDS = 1
    detail = me.get(f"{URL}{create(me, commit, {'title': 'x'}).json()['id']}/").json()
    assert detail["generation_status"] == "failed"


def test_a_sql_problem_needs_tables_and_a_working_query(me, commit, settings):
    settings.CODING_MAX_ROUNDS = 1
    detail = me.get(f"{URL}{create(me, commit, sql_problem(sql_schema=''), language='sql', kind='database').json()['id']}/").json()
    assert detail["generation_status"] == "failed"
    CodingChallenge.objects.all().delete()
    detail = me.get(f"{URL}{create(me, commit, sql_problem(), language='sql', kind='database').json()['id']}/").json()
    assert detail["generation_status"] == "ready"
    row = challenge_row(detail["id"])
    assert row.sql_schema == SQL_SCHEMA and row.order_matters is True
    # the test whose reference returns no rows is kept for SQL (an empty result is a real answer) but never for other languages
    assert row.tests.filter(expected_output="").count() == 1


def test_a_visible_test_that_the_starter_code_already_passes_alone_is_fine_but_all_of_them_is_not():
    challenge = CodingChallenge(language="python")
    tests = [{"input": "1\n", "expected_output": "1"}, {"input": "2\n", "expected_output": "2"}]
    starter = "import sys\nprint(sys.stdin.read().strip())\n"  # echoes the input
    with pytest.raises(problem.Rejected):
        problem._starter_must_not_solve(challenge, starter, "", True, tests)
    problem._starter_must_not_solve(challenge, "print('nope')\n", "", True, tests)


# --- failures ---------------------------------------------------------------------------------------------------------


def test_nothing_to_run_code_with_fails_before_any_model_call(me, commit, settings):
    settings.CODE_EXEC_ALLOW_LOCAL = False
    detail = me.get(f"{URL}{create(me, commit).json()['id']}/").json()
    assert detail["generation_status"] == "failed" and detail["generation_error"] == "local_execution_disabled"


def test_a_language_that_is_not_installed_fails_with_its_reason(me, commit, settings):
    settings.CODE_EXEC_BACKEND = "fake"
    FakeExecutor.unavailable = "language_unavailable"
    detail = me.get(f"{URL}{create(me, commit, make_problem()).json()['id']}/").json()
    assert detail["generation_status"] == "failed" and detail["generation_error"] == "language_unavailable"


def test_an_ai_outage_and_a_blocked_prompt_have_their_own_reasons(me, commit, monkeypatch):
    from apps.Module5_Foundation.ai import llm
    from apps.Module5_Foundation.ai.errors import AIConfigurationError, AIPolicyBlocked, AIUnavailable

    for error, code in ((AIUnavailable("down"), "ai_unavailable"), (AIPolicyBlocked("no"), "content_blocked"), (AIConfigurationError("keys"), "ai_not_configured")):
        CodingChallenge.objects.all().delete()

        def boom(*args, _error=error, **kwargs):
            raise _error

        monkeypatch.setattr(llm, "generate_json", boom)
        detail = me.get(f"{URL}{create(me, commit).json()['id']}/").json()
        assert (detail["generation_status"], detail["generation_error"]) == ("failed", code)


def test_a_failed_challenge_can_be_written_again(me, commit, settings):
    settings.CODING_MAX_ROUNDS = 1
    first = create(me, commit, {"title": "unusable"}).json()
    assert me.get(f"{URL}{first['id']}/").json()["generation_status"] == "failed"
    FakeProvider.queue_chat(make_problem())
    with commit():
        response = me.post(f"{URL}{first['id']}/regenerate/")
    assert response.status_code == 202
    again = me.get(f"{URL}{first['id']}/").json()
    assert again["generation_status"] == "ready" and again["generation_error"] == ""


def test_only_a_failed_challenge_can_be_regenerated(me, ready):
    response = me.post(f"{URL}{ready['id']}/regenerate/")
    assert response.status_code == 409 and response.json()["code"] == "not_failed"


# --- limits, ownership, delete -----------------------------------------------------------------------------------------


def test_one_challenge_is_written_at_a_time(me, candidate):
    running = CodingChallenge.objects.create(owner=candidate, language="python", difficulty="beginner", kind="mixed", duration_minutes=10)
    response = me.post(URL, FORM, format="json")
    assert response.status_code == 409
    assert response.json()["code"] == "generation_in_progress" and response.json()["challenge_id"] == str(running.pk)


def test_the_daily_limit_counts_deleted_ones_and_says_when_it_resets(me, candidate, settings):
    settings.CODING_CHALLENGES_PER_DAY = 2
    now = timezone.now()
    for hours in (5, 1):
        CodingChallenge.objects.create(
            owner=candidate, language="python", difficulty="beginner", kind="mixed", duration_minutes=10, generation_status="ready", deleted_at=now
        )
        CodingChallenge.objects.filter(owner=candidate).update(created_at=now - timedelta(hours=hours))
    response = me.post(URL, FORM, format="json")
    assert response.status_code == 429 and response.json()["code"] == "daily_limit"
    assert response["Retry-After"] and response.json()["resets_at"]
    CodingChallenge.objects.filter(owner=candidate).update(created_at=now - timedelta(hours=25))
    FakeProvider.queue_chat(make_problem())
    assert me.post(URL, FORM, format="json").status_code == 201


def test_someone_elses_challenge_is_not_found(me, other, ready):
    assert other.get(f"{URL}{ready['id']}/").status_code == 404
    assert other.delete(f"{URL}{ready['id']}/").status_code == 404
    assert other.post(f"{URL}{ready['id']}/attempts/").status_code == 404
    assert other.get(URL).json()["count"] == 0


def test_delete_removes_everything_and_leaves_an_empty_shell(me, ready, start):
    start(ready)
    assert me.delete(f"{URL}{ready['id']}/").status_code == 204
    shell = CodingChallenge.objects.get(pk=ready["id"])
    assert shell.deleted_at and shell.statement == "" and shell.reference_solution == "" and shell.topic == ""
    assert not shell.tests.exists() and not shell.attempts.exists()
    assert me.get(f"{URL}{ready['id']}/").status_code == 404
    assert me.get(URL).json()["count"] == 0


def test_the_list_filters_by_status_language_and_search(me, candidate, make_challenge):
    ready = make_challenge()
    CodingChallenge.objects.create(owner=candidate, language="java", difficulty="beginner", kind="mixed", duration_minutes=10, generation_status="failed", title="Parsing logs")
    assert me.get(URL).json()["count"] == 2
    assert me.get(URL, {"status": "failed"}).json()["count"] == 1
    assert me.get(URL, {"status": "not_started"}).json()["results"][0]["id"] == ready["id"]
    assert me.get(URL, {"language": "java"}).json()["count"] == 1
    assert me.get(URL, {"q": "sum"}).json()["count"] == 1
    assert me.get(URL, {"status": "bogus"}).status_code == 400
    assert me.get(URL, {"language": "cobol"}).status_code == 400


def test_a_generation_that_never_finished_is_failed_by_the_sweep(me, candidate, settings):
    old = CodingChallenge.objects.create(owner=candidate, language="python", difficulty="beginner", kind="mixed", duration_minutes=10)
    CodingChallenge.objects.filter(pk=old.pk).update(generation_started_at=timezone.now() - timedelta(minutes=settings.CODING_STALE_MINUTES + 1))
    assert generation.fail_stale() == 1
    row = challenge_row(old.pk)
    assert row.generation_status == GenerationStatus.FAILED and row.generation_error == "generation_timeout"


def test_the_languages_endpoint_says_what_can_run(me, settings):
    body = me.get("/api/candidate/coding/languages/").json()
    assert body["execution_ready"] is True and {lang["id"] for lang in body["languages"]} == {"python", "javascript", "typescript", "java", "cpp", "sql"}
    assert next(lang for lang in body["languages"] if lang["id"] == "python")["available"] is True
    settings.CODE_EXEC_ALLOW_LOCAL = False
    body = me.get("/api/candidate/coding/languages/").json()
    assert body["execution_ready"] is False and body["execution_error"] == "local_execution_disabled"
    assert not any(lang["available"] for lang in body["languages"])


def test_sandbox_failures_do_not_count_as_a_started_generation(me, commit, settings):
    settings.CODE_EXEC_BACKEND = "fake"
    FakeExecutor.handler = lambda language, source, stdin, context: base.ExecResult(base.OK, stdout="")
    FakeProvider.queue_chat(make_problem())
    detail = me.get(f"{URL}{create(me, commit).json()['id']}/").json()
    assert detail["generation_status"] == "failed"  # a reference that prints nothing proves nothing
