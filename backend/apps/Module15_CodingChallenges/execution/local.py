"""Runs candidate code as a child process of this server. For development only.

This is NOT a sandbox. The program gets a stripped environment (no secrets from this process), a private working
directory, a timeout and, on Linux, an address-space limit, and the whole process tree is killed on timeout. It can still
read files the server's user can read and use the network. Production must use Judge0 (execution.judge0); this runner is
refused unless settings.CODE_EXEC_ALLOW_LOCAL is on (it defaults to DEBUG).
"""
import json
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from django.conf import settings

from .. import languages
from .base import COMPILE_ERROR, MEMORY, OK, RUNTIME_ERROR, TIMEOUT, ExecResult, Executor, ExecutionUnavailable, clip

WINDOWS = os.name == "nt"
HARNESS = Path(__file__).with_name("sql_harness.py")
MEMORY_MARKERS = ("MemoryError", "bad_alloc", "OutOfMemoryError", "heap out of memory", "Cannot allocate memory")
COMPILE_SECONDS = 60
MAX_PARALLEL = 4


def _env(workdir):
    env = {
        "PATH": os.environ.get("PATH", ""), "TEMP": workdir, "TMP": workdir, "TMPDIR": workdir, "HOME": workdir,
        "PYTHONIOENCODING": "utf-8", "PYTHONDONTWRITEBYTECODE": "1", "LANG": "C.UTF-8",
    }  # fmt: skip
    for key in ("SYSTEMROOT", "SYSTEMDRIVE", "COMSPEC", "PATHEXT", "WINDIR"):
        if key in os.environ:
            env[key] = os.environ[key]
    return env


def _kill_tree(proc):
    try:
        if WINDOWS:
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], capture_output=True, timeout=10)
        else:
            os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
    except (OSError, subprocess.SubprocessError):
        proc.kill()


def _spawn_options(memory_mb, limit_memory):
    if WINDOWS:
        return {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.CREATE_NO_WINDOW}

    def limits():
        import resource

        if limit_memory:
            size = memory_mb * 1024 * 1024
            resource.setrlimit(resource.RLIMIT_AS, (size, size))
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
        resource.setrlimit(resource.RLIMIT_FSIZE, (64 * 1024 * 1024, 64 * 1024 * 1024))

    return {"start_new_session": True, "preexec_fn": limits}


def _tidy(text, workdir):
    return (text or "").replace(workdir + os.sep, "").replace(workdir, "")


def _execute(cmd, workdir, stdin_text, timeout, memory_mb, limit_memory=True):
    """Run one command to the end (or the timeout). Returns (returncode or None, stdout, stderr, milliseconds)."""
    with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
        started = time.perf_counter()
        proc = subprocess.Popen(
            cmd, cwd=workdir, env=_env(workdir), stdin=subprocess.PIPE, stdout=out, stderr=err, **_spawn_options(memory_mb, limit_memory)
        )
        timed_out = False
        try:
            proc.communicate((stdin_text or "").encode("utf-8"), timeout=timeout)
        except subprocess.TimeoutExpired:
            timed_out = True
            _kill_tree(proc)
            proc.wait()
        elapsed = int((time.perf_counter() - started) * 1000)
        limit = settings.CODING_MAX_OUTPUT_CHARS * 4
        out.seek(0)
        err.seek(0)
        stdout = out.read(limit).decode("utf-8", "replace")
        stderr = err.read(limit).decode("utf-8", "replace")
    return (None if timed_out else proc.returncode), stdout, stderr, elapsed


class LocalExecutor(Executor):
    def available(self, language):
        if language in ("python", "sql"):
            return True
        if language in ("javascript", "typescript"):
            return bool(shutil.which("node"))
        if language == "java":
            return bool(shutil.which("javac") and shutil.which("java"))
        if language == "cpp":
            return bool(shutil.which("g++"))
        return False

    def run_many(self, language, source, inputs, *, context="", time_limit=None, memory_mb=None):
        if language not in languages.LANGUAGES or not self.available(language):
            raise ExecutionUnavailable("language_unavailable", f"{language} is not installed on this server.")
        time_limit = time_limit or settings.CODING_TIME_LIMIT_SECONDS
        memory_mb = memory_mb or settings.CODING_MEMORY_LIMIT_MB
        with tempfile.TemporaryDirectory(prefix="coderun-") as workdir:
            workdir = os.path.realpath(workdir)
            prepared = self._prepare(language, source, workdir, memory_mb)
            if isinstance(prepared, ExecResult):  # did not compile
                return [prepared for _ in inputs]
            command, limit_memory = prepared

            def one(stdin_text):
                if language == "sql":
                    payload = json.dumps({"schema": context, "setup": stdin_text, "query": source, "limit_seconds": time_limit})
                    return self._classify(*_execute(command, workdir, payload, time_limit + 3, memory_mb, limit_memory), workdir, sql=True)
                return self._classify(*_execute(command, workdir, stdin_text, time_limit, memory_mb, limit_memory), workdir)

            with ThreadPoolExecutor(max_workers=max(1, min(MAX_PARALLEL, len(inputs)))) as pool:
                return list(pool.map(one, inputs))

    def _prepare(self, language, source, workdir, memory_mb):
        """Write the code and compile it. Returns (run command, limit memory) or an ExecResult for a compile error."""
        spec = languages.get(language)
        path = Path(workdir) / spec.filename
        path.write_text(source, encoding="utf-8")
        if language == "python":
            return [sys.executable, "-I", "-S", spec.filename], True
        if language == "sql":
            shutil.copyfile(HARNESS, Path(workdir) / "harness.py")
            return [sys.executable, "-I", "-S", "harness.py"], True
        if language == "javascript":
            return [shutil.which("node"), f"--max-old-space-size={memory_mb}", spec.filename], False
        if language == "typescript":
            return [shutil.which("node"), "--experimental-strip-types", "--no-warnings", f"--max-old-space-size={memory_mb}", spec.filename], False
        if language == "java":
            compiled = _execute([shutil.which("javac"), "-encoding", "UTF-8", spec.filename], workdir, "", COMPILE_SECONDS, memory_mb, False)
            if compiled[0] != 0:
                return self._compile_failure(compiled, workdir)
            return [shutil.which("java"), f"-Xmx{memory_mb}m", "-XX:+UseSerialGC", "-cp", ".", "Main"], False
        if language == "cpp":
            exe = "main.exe" if WINDOWS else "main"
            compiled = _execute([shutil.which("g++"), "-O2", "-std=c++17", "-o", exe, spec.filename], workdir, "", COMPILE_SECONDS, memory_mb, False)
            if compiled[0] != 0:
                return self._compile_failure(compiled, workdir)
            return [str(Path(workdir) / exe)], True
        raise ExecutionUnavailable("language_unavailable")

    @staticmethod
    def _compile_failure(compiled, workdir):
        code, stdout, stderr, elapsed = compiled
        message = _tidy(stderr or stdout, workdir) or ("The compiler timed out." if code is None else "The program did not compile.")
        return ExecResult(COMPILE_ERROR, stderr=clip(message), time_ms=elapsed)

    @staticmethod
    def _classify(code, stdout, stderr, elapsed, workdir, sql=False):
        stderr = clip(_tidy(stderr, workdir))
        stdout = clip(stdout)
        if code is None or (sql and code == 124):
            return ExecResult(TIMEOUT, stdout=stdout, stderr=stderr, time_ms=elapsed)
        if code != 0:
            status = MEMORY if any(marker in stderr for marker in MEMORY_MARKERS) else RUNTIME_ERROR
            return ExecResult(status, stdout=stdout, stderr=stderr, time_ms=elapsed)
        return ExecResult(OK, stdout=stdout, stderr=stderr, time_ms=elapsed)
