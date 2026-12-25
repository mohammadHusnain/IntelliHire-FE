"""Deciding whether a program's output is the expected output. Pure code, no AI and no database.

Like most judges it is forgiving about whitespace (trailing spaces, extra blank lines at the end, runs of spaces inside a
line, Windows line endings) and strict about everything else. SQL results whose row order does not matter are compared as
sorted rows.
"""
from decimal import ROUND_HALF_UP, Decimal


def lines(text):
    rows = [" ".join(line.split()) for line in (text or "").replace("\r\n", "\n").replace("\r", "\n").split("\n")]
    while rows and not rows[-1]:
        rows.pop()
    while rows and not rows[0]:
        rows.pop(0)
    return rows


def normalize(text):
    return "\n".join(lines(text))


def matches(expected, actual, ordered=True):
    want, got = lines(expected), lines(actual)
    if not ordered:
        want, got = sorted(want), sorted(got)
    return want == got


def percent(part, whole):
    """A percentage to two decimals, half up, as a Decimal. 0 when there is nothing to divide by."""
    if not whole:
        return Decimal("0.00")
    return (Decimal(part) * 100 / Decimal(whole)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
