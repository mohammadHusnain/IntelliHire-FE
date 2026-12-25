"""What running candidate code looks like to the rest of the module.

Everything else only sees `ExecResult` and `get_executor()`, so the sandbox behind it (a Judge0 service, a local child
process in development, a scripted fake in tests) can change without touching the grading code.
"""
from dataclasses import dataclass, field

from django.conf import settings

# ExecResult.status
OK = "ok"
COMPILE_ERROR = "compile_error"
RUNTIME_ERROR = "runtime_error"
TIMEOUT = "timeout"
MEMORY = "memory"


class ExecutionUnavailable(Exception):
    """The place that runs code cannot be used right now. `code` is a machine word for the candidate's screen."""

    def __init__(self, code, message=""):
        super().__init__(message or code)
        self.code = code


@dataclass
class ExecResult:
    status: str
    stdout: str = ""
    stderr: str = ""
    time_ms: int = 0
    memory_kb: int | None = None
    extra: dict = field(default_factory=dict)


def clip(text, limit=None):
    """Cut long program output so one run cannot fill the database or the response."""
    limit = limit or settings.CODING_MAX_OUTPUT_CHARS
    text = text or ""
    return text if len(text) <= limit else text[:limit] + "\n... output cut"


class Executor:
    def available(self, language):
        raise NotImplementedError

    def run_many(self, language, source, inputs, *, context="", time_limit=None, memory_mb=None):
        """Run `source` once per input and return one ExecResult per input, in order.

        `context` is the table-creating script for SQL. A program that does not compile gives the same
        `compile_error` result for every input. Raises ExecutionUnavailable when nothing could be run.
        """
        raise NotImplementedError


def get_executor():
    backend = settings.CODE_EXEC_BACKEND
    if backend == "local":
        if not settings.CODE_EXEC_ALLOW_LOCAL:
            raise ExecutionUnavailable("local_execution_disabled", "Running code on the application server is switched off.")
        from .local import LocalExecutor

        return LocalExecutor()
    if backend == "judge0":
        if not settings.JUDGE0_URL:
            raise ExecutionUnavailable("execution_not_configured", "No code execution service is configured (JUDGE0_URL).")
        from .judge0 import Judge0Executor

        return Judge0Executor()
    if backend == "fake":
        from .fake import FakeExecutor

        return FakeExecutor()
    raise ExecutionUnavailable("execution_not_configured", f"Unknown CODE_EXEC_BACKEND {backend!r}.")
