"""Turning what the model wrote into a problem we can trust.

The model writes a statement, a reference solution and tests. It is *not* trusted to know the expected outputs: the
reference solution is run on every test input and the output it prints becomes the expected output. A test where the
model's own expectation differs from the reference run is dropped (it is ambiguous or wrong), a test the reference
crashes on is dropped, and the problem is rejected unless enough good tests remain. The candidate's starting code is
also run, so a challenge that its own starter code already solves is rejected.
"""
from django.conf import settings

from .. import languages
from ..execution import base
from ..execution.base import ExecutionUnavailable, get_executor
from . import compare

MAX_VISIBLE = 3
MIN_HIDDEN = 2
MAX_INPUT = 5000


class Rejected(Exception):
    """The model's problem cannot be used; `reason` is a short machine word (logged, not shown)."""

    def __init__(self, reason):
        super().__init__(reason)
        self.reason = reason


def clean_output(text):
    """Line endings as \\n, no trailing spaces, no blank lines at either end. What is stored and shown as expected output."""
    rows = [line.rstrip() for line in (text or "").replace("\r\n", "\n").replace("\r", "\n").split("\n")]
    while rows and not rows[-1]:
        rows.pop()
    while rows and not rows[0]:
        rows.pop(0)
    return "\n".join(rows)


def _clean_input(text):
    return (text or "").replace("\r\n", "\n").replace("\r", "\n")


def _gather(raw_tests):
    seen, tests = set(), []
    for item in raw_tests or []:
        if not isinstance(item, dict):
            continue
        text = _clean_input(item.get("input"))
        if "\x00" in text or len(text) > MAX_INPUT:
            continue
        key = compare.normalize(text)
        if key in seen:
            continue
        seen.add(key)
        tests.append({"input": text, "claimed": item.get("expected_output") or "", "visible": bool(item.get("visible")), "note": (item.get("note") or "")[:200]})
    return tests


def validate(data, challenge):
    """Check one model reply. Returns the problem as a dict, or raises Rejected. May raise ExecutionUnavailable."""
    sql = languages.get(challenge.language).is_sql
    title = (data.get("title") or "").strip()
    statement = (data.get("statement") or "").strip()
    reference = (data.get("reference_solution") or "").strip()
    schema = (data.get("sql_schema") or "").strip() if sql else ""
    if not title or not statement or not reference:
        raise Rejected("incomplete")
    if sql and "create table" not in schema.lower():
        raise Rejected("no_schema")
    tests = _gather(data.get("tests"))
    if len(tests) < settings.CODING_MIN_TESTS:
        raise Rejected("too_few_tests")
    ordered = bool(data.get("order_matters", True)) if sql else True

    executor = get_executor()
    runs = executor.run_many("sql" if sql else "python", reference, [t["input"] for t in tests], context=schema)
    kept = []
    for test, run in zip(tests, runs):
        if run.status != base.OK:
            continue  # the reference cannot answer this input
        produced = clean_output(run.stdout)
        if not compare.matches(test["claimed"], produced, ordered):
            continue  # the model's own expectation disagrees with its solution: ambiguous or wrong
        if not produced and not sql:
            continue  # a test any silent program passes proves nothing
        kept.append({**test, "expected_output": produced})
    if len(kept) < settings.CODING_MIN_TESTS:
        raise Rejected("too_few_good_tests")

    flagged = [t for t in kept if t["visible"]]
    visible = (flagged or kept)[: MAX_VISIBLE if flagged else 2]
    hidden = [t for t in kept if not any(t is v for v in visible)]
    if len(hidden) < MIN_HIDDEN:
        raise Rejected("too_few_hidden")

    spec = languages.get(challenge.language)
    starter = (data.get("starter_code") or "").strip("\n") or spec.starter
    starter_code = starter if starter.endswith("\n") else starter + "\n"
    _starter_must_not_solve(challenge, starter_code, schema, ordered, visible + hidden)

    ordered_tests = [{**t, "is_visible": True} for t in visible] + [{**t, "is_visible": False} for t in hidden]
    return {
        "title": title[:150], "statement": statement, "input_format": (data.get("input_format") or "").strip(),
        "output_format": (data.get("output_format") or "").strip(),
        "constraints": [str(c).strip() for c in (data.get("constraints") or []) if str(c).strip()][:8],
        "starter_code": starter_code, "sql_schema": schema, "order_matters": ordered, "reference_solution": reference,
        "tests": [
            {"input": t["input"], "expected_output": t["expected_output"], "is_visible": t["is_visible"], "note": t["note"]} for t in ordered_tests
        ],
    }  # fmt: skip


def _starter_must_not_solve(challenge, starter, schema, ordered, tests):
    """Run the starting code on the tests: if it already passes all of them the challenge is pointless."""
    try:
        runs = get_executor().run_many(challenge.language, starter, [t["input"] for t in tests], context=schema)
    except ExecutionUnavailable:
        return  # that language cannot be run here; the candidate's own runs will report it
    if all(run.status == base.OK and compare.matches(test["expected_output"], run.stdout, ordered) for test, run in zip(tests, runs)):
        raise Rejected("starter_solves")
