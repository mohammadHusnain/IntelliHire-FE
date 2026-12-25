"""The evaluation engine. Plain arithmetic over the stored answer key: the same answers always give the same result,
and no model is involved."""
from decimal import ROUND_HALF_UP, Decimal

from ..models import Difficulty

STRONG_AT = 75  # a skill at or above this percentage is a strength
WEAK_BELOW = 50  # a skill under this percentage is a weakness
STEP_UP_AT = 80
STEP_DOWN_BELOW = 40
_LADDER = [Difficulty.BEGINNER.value, Difficulty.INTERMEDIATE.value, Difficulty.ADVANCED.value]


def percent(part, whole):
    """`part` of `whole` as a percentage with two decimals, rounded half up; 0 when there is nothing to divide by."""
    if not whole:
        return Decimal("0.00")
    return (Decimal(part) * 100 / Decimal(whole)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def score(questions, selected):
    """Score one sitting.

    `questions` are the assessment's questions in order; `selected` maps a question id to the chosen option index
    (a missing id or None means unanswered). Returns the counts, the percentage and the per-skill breakdown.
    """
    correct = incorrect = unanswered = 0
    by_skill = {}
    for question in questions:
        skill = by_skill.setdefault(question.topic.casefold(), {"skill": question.topic, "total": 0, "correct": 0})
        skill["total"] += 1
        choice = selected.get(question.id)
        if choice is None:
            unanswered += 1
        elif choice == question.correct_index:
            correct += 1
            skill["correct"] += 1
        else:
            incorrect += 1
    total = len(questions)
    breakdown = [{**s, "percentage": float(percent(s["correct"], s["total"]))} for s in by_skill.values()]
    return {
        "total": total, "correct": correct, "incorrect": incorrect, "unanswered": unanswered,
        "percentage": percent(correct, total), "skill_breakdown": breakdown,
    }  # fmt: skip


def skill_levels(breakdown):
    """Strong, middling and weak skills straight from the numbers (the report shows these even when the AI text is missing)."""
    return {
        "strong": [s["skill"] for s in breakdown if s["percentage"] >= STRONG_AT],
        "weak": [s["skill"] for s in breakdown if s["percentage"] < WEAK_BELOW],
    }


def next_difficulty(current, percentage):
    """The level to try next: one step up after a strong result, one down after a weak one, otherwise the same.

    A "mixed" test stays mixed in the middle and moves to advanced or beginner at the extremes.
    """
    value = float(percentage)
    base = Difficulty.INTERMEDIATE.value if current == Difficulty.MIXED.value else current
    at = _LADDER.index(base)
    if value >= STEP_UP_AT:
        at = min(at + 1, len(_LADDER) - 1)
    elif value < STEP_DOWN_BELOW:
        at = max(at - 1, 0)
    elif current == Difficulty.MIXED.value:
        return Difficulty.MIXED.value
    return _LADDER[at]


def next_difficulty_reason(current, percentage, suggested):
    value = float(percentage)
    if suggested == current:
        if value < STEP_DOWN_BELOW:
            return f"A score of {value:g}% means more practice at {suggested} will help: try another {suggested} test after revising."
        return f"Your score of {value:g}% fits this level: try another test at {suggested}."
    if _LADDER.index(suggested) > _LADDER.index(Difficulty.INTERMEDIATE.value if current == Difficulty.MIXED.value else current):
        return f"A score of {value:g}% shows you are ready for more: try {suggested}."
    return f"A score of {value:g}% suggests building up first: try {suggested}."
