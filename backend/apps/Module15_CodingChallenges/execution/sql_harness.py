"""Runs one SQL test in a throwaway in-memory SQLite database. Used by the local executor only.

Reads {"schema", "setup", "query", "limit_seconds"} from standard input. The schema and the test's setup script are
ours and run first; the candidate's query runs after, with ATTACH, DETACH and PRAGMA refused and a time limit. The rows
of the last statement that returns rows are printed one per line, values joined by "|", NULL as nothing: the same
shape `sqlite3` prints, so a reference query and a candidate query are compared like for like.
"""
import json
import sqlite3
import sys
import time

MAX_ROWS = 2000


def show(value):
    if value is None:
        return ""
    if isinstance(value, float):
        return "%.15g" % value
    if isinstance(value, bytes):
        return value.hex()
    return str(value)


def statements(script):
    pending = ""
    for line in script.splitlines(keepends=True):
        pending += line
        if sqlite3.complete_statement(pending):
            yield pending
            pending = ""
    if pending.strip():
        yield pending


def main():
    request = json.load(sys.stdin)
    con = sqlite3.connect(":memory:")
    con.executescript(request.get("schema") or "")
    con.executescript(request.get("setup") or "")
    deadline = time.monotonic() + float(request.get("limit_seconds") or 5)

    def stop():
        return 1 if time.monotonic() > deadline else 0

    def authorize(action, *_):
        denied = (sqlite3.SQLITE_ATTACH, sqlite3.SQLITE_DETACH, sqlite3.SQLITE_PRAGMA)
        return sqlite3.SQLITE_DENY if action in denied else sqlite3.SQLITE_OK

    con.set_progress_handler(stop, 10000)
    con.set_authorizer(authorize)
    rows = None
    try:
        for statement in statements(request["query"]):
            cursor = con.execute(statement)
            if cursor.description is not None:
                rows = cursor.fetchmany(MAX_ROWS)
    except sqlite3.OperationalError as exc:
        if "interrupted" in str(exc):
            sys.stderr.write("Time limit exceeded\n")
            sys.exit(124)
        sys.stderr.write(f"SQL error: {exc}\n")
        sys.exit(1)
    except sqlite3.Error as exc:
        sys.stderr.write(f"SQL error: {exc}\n")
        sys.exit(1)
    for row in rows or []:
        sys.stdout.write("|".join(show(v) for v in row) + "\n")


main()
