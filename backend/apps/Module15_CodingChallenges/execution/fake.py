"""A scripted executor for tests: no process is started, the test decides what each run returns."""
from .base import OK, ExecResult, Executor, ExecutionUnavailable


class FakeExecutor(Executor):
    handler = None  # callable(language, source, stdin, context) -> ExecResult
    unavailable = None  # an ExecutionUnavailable code to raise instead of running
    calls = []

    @classmethod
    def reset(cls):
        cls.handler = None
        cls.unavailable = None
        cls.calls = []

    def available(self, language):
        return self.unavailable is None

    def run_many(self, language, source, inputs, *, context="", time_limit=None, memory_mb=None):
        if self.unavailable:
            raise ExecutionUnavailable(self.unavailable)
        results = []
        for stdin in inputs:
            type(self).calls.append({"language": language, "source": source, "stdin": stdin, "context": context})
            handler = type(self).handler
            results.append(handler(language, source, stdin, context) if handler else ExecResult(OK, stdout="", time_ms=1))
        return results
