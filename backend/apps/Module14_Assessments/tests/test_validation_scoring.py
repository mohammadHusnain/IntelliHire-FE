"""Pure logic: no database. The question checks, the scoring arithmetic and the difficulty rules."""
from decimal import Decimal
from types import SimpleNamespace
from uuid import uuid4

import pytest

from ..services import generation, scoring, validation


def raw(n=1, **over):
    base = {
        "question": f"Which statement about w{n}a and w{n}b with w{n}c is true during w{n}d runs?",
        "options": [f"Alpha {n}", f"Beta {n}", f"Gamma {n}", f"Delta {n}"],
        "correct_index": 1, "explanation": "Because beta is what the framework guarantees.", "topic": "React Hooks", "difficulty": "intermediate",
    }
    base.update(over)
    return base


# --- validation ----------------------------------------------------------------------------------------------------


def test_a_good_question_is_kept_and_its_key_follows_the_shuffle():
    kept = validation.accept([raw()], [], fallback_difficulties=["intermediate"])
    assert len(kept) == 1
    question = kept[0]
    assert sorted(question["options"]) == ["Alpha 1", "Beta 1", "Delta 1", "Gamma 1"]
    assert question["options"][question["correct_index"]] == "Beta 1"  # the key moved with its option


def test_shuffling_is_stable_for_the_same_question():
    a = validation.accept([raw()], [], fallback_difficulties=["intermediate"])[0]
    b = validation.accept([raw()], [], fallback_difficulties=["intermediate"])[0]
    assert a == b


def test_the_correct_answer_is_not_always_in_the_same_place():
    positions = {validation.accept([raw(n)], [], fallback_difficulties=["intermediate"])[0]["correct_index"] for n in range(1, 40)}
    assert len(positions) >= 3


@pytest.mark.parametrize(
    "change",
    [
        {"options": ["A", "B", "C"]},
        {"options": ["A", "B", "C", "D", "E"]},
        {"options": ["Same", "same", "C", "D"]},
        {"options": ["A", "", "C", "D"]},
        {"options": "not a list"},
        {"correct_index": 4},
        {"correct_index": -1},
        {"correct_index": True},
        {"correct_index": "1"},
        {"question": "  "},
        {"explanation": ""},
        {"topic": ""},
        {"options": ["A", "B", "C", "All of the above"]},
        {"options": ["A", "B", "C", "None of the above"]},
        {"options": ["A", "B", "C", "Both A and B"]},
        {"options": ["A", "B", "C", "Options A and C"]},
    ],
)
def test_bad_questions_are_dropped(change):
    assert validation.accept([raw(**change)], [], fallback_difficulties=["intermediate"]) == []


def test_code_options_that_contain_or_are_not_mistaken_for_relative_answers():
    options = ["x = a or b", "x = a and b", "x = not a", "x = a if b else None"]
    assert len(validation.accept([raw(options=options)], [], fallback_difficulties=["intermediate"])) == 1


def test_a_non_object_is_dropped():
    assert validation.accept(["text", None, 5], [], fallback_difficulties=["intermediate"]) == []


def test_exact_and_near_duplicates_are_dropped():
    first = validation.accept([raw(1)], [], fallback_difficulties=["intermediate"])
    same = raw(1, options=["W", "X", "Y", "Z"])
    near = raw(1, question="Which statement about w1a and w1b with w1c is true during w1d runs today?")
    other = raw(2)
    kept = validation.accept([same, near, other], first, fallback_difficulties=["intermediate"] * 3)
    assert [q["text"] for q in kept] == [other["question"]]


def test_duplicates_inside_one_batch_are_dropped():
    kept = validation.accept([raw(1), raw(1), raw(2)], [], fallback_difficulties=["intermediate"] * 3)
    assert len(kept) == 2


def test_unknown_difficulty_falls_back_to_the_plan():
    kept = validation.accept([raw(difficulty="expert")], [], fallback_difficulties=["advanced"])
    assert kept[0]["difficulty"] == "advanced"


def test_topic_takes_the_spelling_of_a_requested_skill():
    kept = validation.accept([raw(topic="react hooks")], [], fallback_difficulties=["intermediate"], skills=["React Hooks", "CSS"])
    assert kept[0]["topic"] == "React Hooks"


def test_text_is_whitespace_normalised():
    kept = validation.accept([raw(question="  Which   statement\nabout w9a w9b w9c w9d?  ")], [], fallback_difficulties=["intermediate"])
    assert kept[0]["text"] == "Which statement about w9a w9b w9c w9d?"


# --- difficulty plan -----------------------------------------------------------------------------------------------


@pytest.mark.parametrize("level", ["beginner", "intermediate", "advanced"])
def test_a_single_level_plan(level):
    assert generation.difficulty_plan(level, 20) == {level: 20}


@pytest.mark.parametrize("count", range(5, 51))
def test_a_mixed_plan_always_adds_up(count):
    plan = generation.difficulty_plan("mixed", count)
    assert sum(plan.values()) == count
    assert set(plan) <= {"beginner", "intermediate", "advanced"}


def test_a_mixed_plan_leans_on_the_middle():
    assert generation.difficulty_plan("mixed", 20) == {"beginner": 6, "intermediate": 10, "advanced": 4}


def test_next_levels_never_ask_for_more_than_is_missing_even_if_the_model_ignored_the_plan():
    plan = generation.difficulty_plan("mixed", 10)  # 3 / 5 / 2
    kept = [{"difficulty": "advanced"}] * 6  # the model wrote six advanced ones
    levels = generation.next_levels(plan, kept, 10, 8, "mixed")
    assert len(levels) == 4


def test_every_batch_of_a_mixed_test_gets_a_mix_of_levels():
    plan = generation.difficulty_plan("mixed", 20)  # 6 / 10 / 4
    levels = generation.next_levels(plan, [], 20, 8, "mixed")
    assert len(levels) == 8 and set(levels) == {"beginner", "intermediate", "advanced"}


def test_spreading_keeps_the_counts():
    levels = generation._spread({"beginner": 6, "intermediate": 10, "advanced": 4})
    assert sorted(levels) == sorted(["beginner"] * 6 + ["intermediate"] * 10 + ["advanced"] * 4)


def test_next_levels_are_capped_by_the_batch_size():
    assert len(generation.next_levels({"beginner": 50}, [], 50, 8, "beginner")) == 8


def test_next_levels_are_empty_when_the_test_is_full():
    assert generation.next_levels({"beginner": 2}, [{"difficulty": "beginner"}] * 2, 2, 8, "beginner") == []


# --- scoring -------------------------------------------------------------------------------------------------------


def question(topic, correct=0):
    return SimpleNamespace(id=uuid4(), topic=topic, correct_index=correct)


def test_the_example_from_the_brief_15_of_20_is_75_percent():
    questions = [question("React Hooks") for _ in range(20)]
    selected = {q.id: (0 if i < 15 else 1) for i, q in enumerate(questions)}
    result = scoring.score(questions, selected)
    assert (result["total"], result["correct"], result["incorrect"], result["unanswered"]) == (20, 15, 5, 0)
    assert result["percentage"] == Decimal("75.00")


def test_unanswered_questions_count_against_the_score_but_are_reported_apart():
    questions = [question("A") for _ in range(4)]
    result = scoring.score(questions, {questions[0].id: 0, questions[1].id: 2, questions[2].id: None})
    assert (result["correct"], result["incorrect"], result["unanswered"]) == (1, 1, 2)
    assert result["percentage"] == Decimal("25.00")


def test_counts_always_add_up_to_the_total():
    questions = [question("A", correct=i % 4) for i in range(13)]
    selected = {q.id: (q.correct_index if i % 3 == 0 else (q.correct_index + 1) % 4 if i % 3 == 1 else None) for i, q in enumerate(questions)}
    result = scoring.score(questions, selected)
    assert result["correct"] + result["incorrect"] + result["unanswered"] == result["total"] == 13


def test_percentages_round_half_up():
    assert scoring.percent(1, 8) == Decimal("12.50")
    assert scoring.percent(1, 3) == Decimal("33.33")
    assert scoring.percent(2, 3) == Decimal("66.67")
    assert scoring.percent(0, 0) == Decimal("0.00")


def test_the_skill_breakdown_groups_case_insensitively_in_first_seen_order():
    questions = [question("React Hooks"), question("State"), question("react hooks"), question("State"), question("API")]
    selected = {questions[0].id: 0, questions[2].id: 1, questions[1].id: 0, questions[3].id: 0, questions[4].id: 0}
    breakdown = scoring.score(questions, selected)["skill_breakdown"]
    assert [(s["skill"], s["correct"], s["total"], s["percentage"]) for s in breakdown] == [
        ("React Hooks", 1, 2, 50.0), ("State", 2, 2, 100.0), ("API", 1, 1, 100.0),
    ]


def test_an_empty_test_scores_zero_without_dividing_by_zero():
    result = scoring.score([], {})
    assert result["total"] == 0 and result["percentage"] == Decimal("0.00") and result["skill_breakdown"] == []


def test_skill_levels_split_strong_and_weak():
    breakdown = [{"skill": "A", "percentage": 100.0}, {"skill": "B", "percentage": 75.0}, {"skill": "C", "percentage": 60.0}, {"skill": "D", "percentage": 49.99}]
    assert scoring.skill_levels(breakdown) == {"strong": ["A", "B"], "weak": ["D"]}


@pytest.mark.parametrize(
    "current,percentage,expected",
    [
        ("beginner", 90, "intermediate"), ("beginner", 60, "beginner"), ("beginner", 10, "beginner"),
        ("intermediate", 80, "advanced"), ("intermediate", 79.99, "intermediate"), ("intermediate", 39.99, "beginner"),
        ("advanced", 95, "advanced"), ("advanced", 20, "intermediate"),
        ("mixed", 85, "advanced"), ("mixed", 60, "mixed"), ("mixed", 30, "beginner"),
    ],
)
def test_the_next_difficulty_comes_from_the_score(current, percentage, expected):
    assert scoring.next_difficulty(current, percentage) == expected


def test_the_reason_matches_the_direction():
    assert "ready for more" in scoring.next_difficulty_reason("beginner", 90, "intermediate")
    assert "building up" in scoring.next_difficulty_reason("advanced", 20, "intermediate")
    assert "fits this level" in scoring.next_difficulty_reason("intermediate", 60, "intermediate")
    assert "more practice" in scoring.next_difficulty_reason("beginner", 10, "beginner")
