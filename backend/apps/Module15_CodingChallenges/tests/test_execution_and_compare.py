"""The code runner (really runs programs) and the output comparison (pure code)."""
import os
import shutil
from decimal import Decimal

import pytest
import requests

from ..execution import base
from ..execution.base import ExecutionUnavailable, get_executor
from ..execution.fake import FakeExecutor
from ..execution.judge0 import Judge0Executor
from ..services import compare

pytestmark = pytest.mark.django_db


def run(language, source, inputs=("",), **kwargs):
    return get_executor().run_many(language, source, list(inputs), **kwargs)


# --- comparing output -------------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "expected, actual",
    [
        ("3", "3\n"), ("3", "3\r\n"), ("1 2 3", "1   2 3  \n\n"), ("a\nb", "a\r\nb\r\n"), ("", "\n\n"), ("x", "\n\nx"),
    ],
)  # fmt: skip
def test_equal_output_is_forgiving_about_whitespace(expected, actual):
    assert compare.matches(expected, actual)


@pytest.mark.parametrize("expected, actual", [("3", "4"), ("1 2", "12"), ("a\nb", "b\na"), ("3", ""), ("3", "3 3"), ("A", "a")])
def test_different_output_does_not_match(expected, actual):
    assert not compare.matches(expected, actual)


def test_unordered_rows_match_in_any_order_but_still_need_the_same_rows():
    assert compare.matches("a\nb\nc", "c\na\nb", ordered=False)
    assert not compare.matches("a\nb\nc", "c\na", ordered=False)
    assert not compare.matches("a\nb", "b\na", ordered=True)


def test_percent_rounds_half_up_and_never_divides_by_zero():
    assert compare.percent(1, 3) == Decimal("33.33")
    assert compare.percent(2, 3) == Decimal("66.67")
    assert compare.percent(1, 8) == Decimal("12.50")
    assert compare.percent(5, 5) == Decimal("100.00")
    assert compare.percent(0, 0) == Decimal("0.00")


# --- the local runner (runs real programs) ---------------------------------------------------------------------------


def test_python_runs_a_program_and_reads_its_input():
    [first, second] = run("python", "import sys\nprint(sum(map(int, sys.stdin.read().split())))\n", ["1 2 3", "10 20"])
    assert (first.status, first.stdout.strip()) == (base.OK, "6")
    assert (second.status, second.stdout.strip()) == (base.OK, "30")
    assert first.time_ms >= 0


def test_a_crash_is_a_runtime_error_with_the_message():
    [result] = run("python", "print(1 / 0)\n")
    assert result.status == base.RUNTIME_ERROR
    assert "ZeroDivisionError" in result.stderr


def test_an_endless_loop_is_stopped_at_the_time_limit():
    [result] = run("python", "while True:\n    pass\n", time_limit=1)
    assert result.status == base.TIMEOUT
    assert result.time_ms < 4000


def test_the_program_does_not_see_the_servers_secrets():
    os.environ["SOME_SECRET_KEY_FOR_TEST"] = "hunter2"
    try:
        [result] = run("python", "import os\nprint(os.environ.get('SOME_SECRET_KEY_FOR_TEST', 'absent'))\n")
    finally:
        del os.environ["SOME_SECRET_KEY_FOR_TEST"]
    assert result.stdout.strip() == "absent"


def test_output_is_cut_so_one_run_cannot_flood_the_response(settings):
    settings.CODING_MAX_OUTPUT_CHARS = 500
    [result] = run("python", "print('x' * 100000)\n")
    assert len(result.stdout) < 600
    assert result.stdout.endswith("output cut")


@pytest.mark.skipif(not shutil.which("node"), reason="node is not installed")
def test_javascript_and_typescript_run():
    js = "const t=require('fs').readFileSync(0,'utf8').trim().split(/\\s+/).map(Number);console.log(t.reduce((a,b)=>a+b,0));\n"
    ts = "import {readFileSync} from 'fs';\nconst t: number[] = readFileSync(0,'utf8').trim().split(/\\s+/).map(Number);\nconsole.log(t.reduce((a,b)=>a+b,0));\n"
    assert run("javascript", js, ["4 5"])[0].stdout.strip() == "9"
    assert run("typescript", ts, ["4 5"])[0].stdout.strip() == "9"


@pytest.mark.skipif(not shutil.which("g++"), reason="g++ is not installed")
def test_cpp_compiles_once_and_a_compile_error_is_reported_for_every_input():
    good = "#include <iostream>\nint main(){long long t=0,x;while(std::cin>>x)t+=x;std::cout<<t<<std::endl;}\n"
    assert [r.stdout.strip() for r in run("cpp", good, ["1 2", "3 4"])] == ["3", "7"]
    broken = run("cpp", "int main( {", ["", ""])
    assert [r.status for r in broken] == [base.COMPILE_ERROR, base.COMPILE_ERROR]
    assert "error" in broken[0].stderr
    assert "coderun-" not in broken[0].stderr  # the temporary folder is not leaked into the message


@pytest.mark.skipif(not (shutil.which("javac") and shutil.which("java")), reason="a JDK is not installed")
def test_java_runs_and_reports_compile_errors():
    good = "import java.util.*;\npublic class Main{public static void main(String[] a){Scanner s=new Scanner(System.in);System.out.println(s.nextInt()*2);}}\n"
    assert run("java", good, ["21"])[0].stdout.strip() == "42"
    assert run("java", "public class Main { void f( }", [""])[0].status == base.COMPILE_ERROR


SCHEMA = "CREATE TABLE t (id INTEGER, name TEXT, score REAL);"
SETUP = "INSERT INTO t VALUES (1, 'a', 1.5), (2, 'b', NULL);"


def test_sql_runs_a_query_against_the_tests_own_data():
    [result] = run("sql", "SELECT id, name, score FROM t ORDER BY id;", [SETUP], context=SCHEMA)
    assert result.status == base.OK
    assert compare.matches("1|a|1.5\n2|b|", result.stdout)


def test_sql_errors_and_forbidden_statements_are_runtime_errors():
    assert run("sql", "SELECT * FROM missing;", [SETUP], context=SCHEMA)[0].status == base.RUNTIME_ERROR
    assert run("sql", "PRAGMA table_info(t);", [SETUP], context=SCHEMA)[0].status == base.RUNTIME_ERROR
    assert run("sql", "ATTACH DATABASE 'x.db' AS other;", [SETUP], context=SCHEMA)[0].status == base.RUNTIME_ERROR


def test_a_runaway_sql_query_times_out():
    query = "WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c) SELECT count(*) FROM c;"
    assert run("sql", query, [SETUP], context=SCHEMA, time_limit=1)[0].status == base.TIMEOUT


# --- choosing and guarding the sandbox ----------------------------------------------------------------------------------


def test_the_local_runner_is_refused_unless_switched_on(settings):
    settings.CODE_EXEC_ALLOW_LOCAL = False
    with pytest.raises(ExecutionUnavailable) as exc:
        get_executor()
    assert exc.value.code == "local_execution_disabled"


def test_judge0_needs_a_url(settings):
    settings.CODE_EXEC_BACKEND = "judge0"
    settings.JUDGE0_URL = ""
    with pytest.raises(ExecutionUnavailable) as exc:
        get_executor()
    assert exc.value.code == "execution_not_configured"


def test_an_unknown_backend_is_refused(settings):
    settings.CODE_EXEC_BACKEND = "magic"
    with pytest.raises(ExecutionUnavailable):
        get_executor()


def test_the_fake_executor_is_scripted_and_records_calls(settings):
    settings.CODE_EXEC_BACKEND = "fake"
    FakeExecutor.handler = lambda language, source, stdin, context: base.ExecResult(base.OK, stdout=stdin.upper())
    assert [r.stdout for r in run("python", "x", ["ab", "cd"])] == ["AB", "CD"]
    assert len(FakeExecutor.calls) == 2


# --- Judge0 (the HTTP contract, with the network stubbed) ----------------------------------------------------------------


class _Response:
    def __init__(self, status_code=201, body=None):
        self.status_code, self._body, self.text = status_code, body or {}, "x"

    def json(self):
        return self._body


def _b64(text):
    import base64

    return base64.b64encode(text.encode()).decode()


def test_judge0_sends_the_submission_and_maps_the_verdicts(settings, monkeypatch):
    settings.CODE_EXEC_BACKEND = "judge0"
    settings.JUDGE0_URL = "http://judge0.test"
    settings.JUDGE0_TOKEN = "tok"
    sent = []
    replies = {
        "a": {"status": {"id": 3}, "stdout": _b64("6\n"), "time": "0.012", "memory": 3000},
        "b": {"status": {"id": 5}, "time": "3.0", "memory": 100},
        "c": {"status": {"id": 6}, "compile_output": _b64("main.cpp:1: error")},
        "d": {"status": {"id": 11}, "stderr": _b64("Traceback: boom"), "time": "0.1"},
        "e": {"status": {"id": 11}, "stderr": _b64("std::bad_alloc"), "time": "0.1"},
    }  # chosen by the input sent, because the submissions go out in parallel

    def post(url, json, headers, timeout):
        sent.append((url, json, headers))
        import base64

        return _Response(201, replies[base64.b64decode(json["stdin"]).decode()])

    monkeypatch.setattr(requests, "post", post)
    results = Judge0Executor().run_many("python", "print(6)", ["a", "b", "c", "d", "e"])
    assert [r.status for r in results] == [base.OK, base.TIMEOUT, base.COMPILE_ERROR, base.RUNTIME_ERROR, base.MEMORY]
    assert results[0].stdout == "6\n" and results[0].time_ms == 12 and results[0].memory_kb == 3000
    url, body, headers = sent[0]
    assert url.startswith("http://judge0.test/submissions?") and "wait=true" in url
    assert headers["X-Auth-Token"] == "tok"
    assert body["language_id"] == 92 and body["memory_limit"] == settings.CODING_MEMORY_LIMIT_MB * 1024


def test_judge0_outages_are_reported_as_unavailable_not_as_a_wrong_answer(settings, monkeypatch):
    settings.CODE_EXEC_BACKEND = "judge0"
    settings.JUDGE0_URL = "http://judge0.test"

    def down(*args, **kwargs):
        raise requests.ConnectionError("refused")

    monkeypatch.setattr(requests, "post", down)
    with pytest.raises(ExecutionUnavailable) as exc:
        Judge0Executor().run_many("python", "print(1)", [""])
    assert exc.value.code == "execution_unavailable"
    monkeypatch.setattr(requests, "post", lambda *a, **k: _Response(503))
    with pytest.raises(ExecutionUnavailable):
        Judge0Executor().run_many("python", "print(1)", [""])
    monkeypatch.setattr(requests, "post", lambda *a, **k: _Response(201, {"status": {"id": 13}}))  # Judge0's own internal error
    with pytest.raises(ExecutionUnavailable):
        Judge0Executor().run_many("python", "print(1)", [""])


def test_judge0_sql_is_sent_as_one_script(settings, monkeypatch):
    import base64

    settings.CODE_EXEC_BACKEND = "judge0"
    settings.JUDGE0_URL = "http://judge0.test"
    seen = {}

    def post(url, json, headers, timeout):
        seen["script"] = base64.b64decode(json["source_code"]).decode()
        return _Response(201, {"status": {"id": 3}, "stdout": _b64("a\n")})

    monkeypatch.setattr(requests, "post", post)
    Judge0Executor().run_many("sql", "SELECT name FROM t;", [SETUP], context=SCHEMA)
    script = seen["script"]
    assert script.index(".mode list") < script.index("CREATE TABLE") < script.index("INSERT INTO") < script.index("SELECT name")
