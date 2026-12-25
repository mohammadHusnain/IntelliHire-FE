"""Running a candidate's code against tests and judging each result.

The executor only says what the program printed and how it ended; whether that is *right* is decided here, in code, by
comparing with the expected output. A test is `passed`, `failed` (ran, wrong output), `error` (crashed), `timeout`,
`memory` or `compile_error`.
"""
from django.conf import settings

from .. import languages
from ..execution import base
from ..execution.base import get_executor
from ..models import CaseStatus
from . import compare

FAST_BELOW = 0.10  # of the time limit
OK_BELOW = 0.50


def _judge(result, case, ordered):
    if result.status == base.COMPILE_ERROR:
        return CaseStatus.COMPILE_ERROR
    if result.status == base.TIMEOUT:
        return CaseStatus.TIMEOUT
    if result.status == base.MEMORY:
        return CaseStatus.MEMORY
    if result.status == base.RUNTIME_ERROR:
        return CaseStatus.ERROR
    return CaseStatus.PASSED if compare.matches(case.expected_output, result.stdout, ordered) else CaseStatus.FAILED


def run_cases(challenge, code, cases):
    """Run `code` on every case and return one result dict per case, in order.

    The dicts carry everything (the actual output too); callers decide what a candidate may see. Raises
    ExecutionUnavailable when the code could not be run at all.
    """
    cases = list(cases)
    if not cases:
        return []
    executor = get_executor()
    raw = executor.run_many(
        challenge.language, code, [c.input for c in cases], context=challenge.sql_schema if languages.get(challenge.language).is_sql else ""
    )
    results = []
    for case, result in zip(cases, raw):
        status = _judge(result, case, challenge.order_matters if languages.get(challenge.language).is_sql else True)
        results.append(
            {
                "test_id": str(case.pk), "status": status.value, "time_ms": result.time_ms, "memory_kb": result.memory_kb,
                "actual": result.stdout, "error": result.stderr if status != CaseStatus.PASSED else "",
            }  # fmt: skip
        )
    return results


def run_custom(challenge, code, stdin_text):
    """One run on input the candidate typed. There is nothing to compare with: the output is just shown."""
    spec = languages.get(challenge.language)
    result = get_executor().run_many(challenge.language, code, [stdin_text or ""], context=challenge.sql_schema if spec.is_sql else "")[0]
    return {"status": result.status, "stdout": result.stdout, "stderr": result.stderr, "time_ms": result.time_ms, "memory_kb": result.memory_kb}


def outcome(results):
    """One word for a set of results: passed, failed, compile_error, timeout, memory or error (the worst thing seen)."""
    statuses = {r["status"] for r in results}
    if not statuses:
        return "failed"
    for word in ("compile_error", "timeout", "memory", "error"):
        if word in statuses:
            return word
    return "passed" if statuses == {"passed"} else "failed"


def performance(results):
    """Speed and memory measured while the tests ran, and a plain rating of the slowest test against the time limit."""
    ran = [r for r in results if r["status"] != CaseStatus.COMPILE_ERROR.value]
    if not ran:
        return {}
    limit_ms = settings.CODING_TIME_LIMIT_SECONDS * 1000
    slowest = max(r["time_ms"] for r in ran)
    memories = [r["memory_kb"] for r in ran if r["memory_kb"]]
    ratio = slowest / limit_ms
    rating = "fast" if ratio < FAST_BELOW else "acceptable" if ratio < OK_BELOW else "slow"
    if any(r["status"] == CaseStatus.TIMEOUT.value for r in ran):
        rating = "too_slow"
    return {
        "max_time_ms": slowest, "average_time_ms": int(sum(r["time_ms"] for r in ran) / len(ran)), "time_limit_ms": limit_ms,
        "max_memory_kb": max(memories) if memories else None, "memory_limit_kb": settings.CODING_MEMORY_LIMIT_MB * 1024, "rating": rating,
    }  # fmt: skip
