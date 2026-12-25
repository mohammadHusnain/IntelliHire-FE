"""Runs candidate code on a Judge0 service (https://github.com/judge0/judge0), the production sandbox.

Judge0 isolates every submission (containers, cgroup time and memory limits, no network by default), so nothing a
candidate writes can touch this server. Point JUDGE0_URL at a self-hosted instance and, if it has authentication
enabled, set JUDGE0_TOKEN. Each input is one submission, sent in parallel.

SQL: Judge0 runs the script with the `sqlite3` shell, so the tables, the test's setup script and the candidate's query
are joined into one script that prints plain `|`-separated rows without headers.
"""
import base64
import logging
from concurrent.futures import ThreadPoolExecutor

import requests
from django.conf import settings

from .. import languages
from .base import COMPILE_ERROR, MEMORY, OK, RUNTIME_ERROR, TIMEOUT, ExecResult, Executor, ExecutionUnavailable, clip

logger = logging.getLogger(__name__)

MAX_PARALLEL = 4
MEMORY_MARKERS = ("MemoryError", "bad_alloc", "OutOfMemoryError", "heap out of memory", "Cannot allocate memory")


def _b64(text):
    return base64.b64encode((text or "").encode("utf-8")).decode("ascii")


def _text(value):
    if not value:
        return ""
    try:
        return base64.b64decode(value).decode("utf-8", "replace")
    except (ValueError, TypeError):
        return str(value)


class Judge0Executor(Executor):
    def available(self, language):
        return language in languages.LANGUAGES

    def _headers(self):
        headers = {"Content-Type": "application/json"}
        if settings.JUDGE0_TOKEN:
            headers["X-Auth-Token"] = settings.JUDGE0_TOKEN
        return headers

    def run_many(self, language, source, inputs, *, context="", time_limit=None, memory_mb=None):
        spec = languages.get(language)
        time_limit = time_limit or settings.CODING_TIME_LIMIT_SECONDS
        memory_mb = memory_mb or settings.CODING_MEMORY_LIMIT_MB
        url = settings.JUDGE0_URL.rstrip("/") + "/submissions?base64_encoded=true&wait=true"

        def one(stdin_text):
            if spec.is_sql:
                script = f".headers off\n.mode list\n{context}\n{stdin_text}\n{source}\n"
                stdin_text = ""
            else:
                script = source
            body = {
                "language_id": spec.judge0_id, "source_code": _b64(script), "stdin": _b64(stdin_text),
                "cpu_time_limit": float(time_limit), "wall_time_limit": float(time_limit) * 2 + 2, "memory_limit": int(memory_mb) * 1024,
            }  # fmt: skip
            try:
                response = requests.post(url, json=body, headers=self._headers(), timeout=time_limit * 2 + 20)
            except requests.RequestException as exc:
                logger.warning("Judge0 unreachable: %s", exc)
                raise ExecutionUnavailable("execution_unavailable", "The code execution service could not be reached.") from exc
            if response.status_code >= 500 or response.status_code in (401, 403, 429):
                logger.warning("Judge0 answered %s", response.status_code)
                raise ExecutionUnavailable("execution_unavailable", f"The code execution service answered {response.status_code}.")
            if response.status_code >= 400:
                logger.warning("Judge0 refused a submission: %s %s", response.status_code, response.text[:200])
                raise ExecutionUnavailable("execution_error", "The code execution service refused the request.")
            return self._result(response.json())

        with ThreadPoolExecutor(max_workers=max(1, min(MAX_PARALLEL, len(inputs)))) as pool:
            return list(pool.map(one, inputs))

    @staticmethod
    def _result(data):
        status = (data.get("status") or {}).get("id")
        stdout, stderr = clip(_text(data.get("stdout"))), _text(data.get("stderr"))
        compile_output, message = _text(data.get("compile_output")), _text(data.get("message"))
        elapsed = int(float(data.get("time") or 0) * 1000)
        memory = data.get("memory")
        common = {"time_ms": elapsed, "memory_kb": int(memory) if memory else None}
        if status == 3:
            return ExecResult(OK, stdout=stdout, stderr=clip(stderr), **common)
        if status == 5:
            return ExecResult(TIMEOUT, stdout=stdout, stderr=clip(stderr), **common)
        if status == 6:
            return ExecResult(COMPILE_ERROR, stderr=clip(compile_output or stderr or message), **common)
        if status in (7, 8, 9, 10, 11, 12):
            text = clip(stderr or message)
            return ExecResult(MEMORY if any(m in text for m in MEMORY_MARKERS) else RUNTIME_ERROR, stdout=stdout, stderr=text, **common)
        raise ExecutionUnavailable("execution_error", f"The code execution service reported status {status}.")
