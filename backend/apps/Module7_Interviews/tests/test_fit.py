"""The screening fit check: what the call established against what the role requires. Plain code, no database."""
from ..models import Recommendation
from ..services import fit
from ..services.kinds import rules_for
from .conftest import UNKNOWN_FACTS

ROLE = {
    "salary_min": 150000, "salary_max": 200000, "salary_currency": "PKR", "work_mode": "onsite", "location": "Lahore",
    "employment_type": "full_time", "min_experience_years": 2, "education_level": "bachelor",
}  # fmt: skip


def facts(**overrides):
    return {**UNKNOWN_FACTS, **overrides}


def status(result, key):
    return next(row["status"] for row in result["checks"] if row["key"] == key)


def test_a_candidate_inside_every_requirement_fits():
    result = fit.check(ROLE, facts(
        expected_salary=180000, expected_salary_stated="180k a month", work_arrangement_ok="yes", employment_type_ok="yes",
        years_experience=3, highest_education="bachelor", graduation_year=2021, availability="One month notice",
    ))  # fmt: skip
    assert result["meets_requirements"] is True
    assert {row["key"]: row["status"] for row in result["checks"]} == {
        "salary": "pass", "work_arrangement": "pass", "employment_type": "pass", "experience": "pass", "education": "pass",
        "graduation_year": "info", "availability": "info",
    }  # fmt: skip


def test_a_salary_above_the_posted_maximum_fails():
    result = fit.check(ROLE, facts(expected_salary=300000, expected_salary_stated="300k"))
    assert result["meets_requirements"] is False and status(result, "salary") == "fail"
    assert "300,000 PKR" in result["checks"][0]["detail"] and "200,000 PKR" in result["checks"][0]["detail"]


def test_each_hard_requirement_can_fail_on_its_own():
    assert status(fit.check(ROLE, facts(work_arrangement_ok="no")), "work_arrangement") == "fail"
    assert status(fit.check(ROLE, facts(employment_type_ok="no")), "employment_type") == "fail"
    assert status(fit.check(ROLE, facts(years_experience=1)), "experience") == "fail"
    assert status(fit.check(ROLE, facts(highest_education="intermediate")), "education") == "fail"


def test_what_the_call_did_not_establish_never_fails_a_candidate():
    result = fit.check(ROLE, facts())
    assert result["meets_requirements"] is True and {row["status"] for row in result["checks"]} == {"unknown"}


def test_a_role_without_requirements_has_nothing_to_check():
    assert fit.check({}, facts(expected_salary=999999))["checks"] == []


def test_screening_never_advances_a_candidate_outside_the_requirements():
    rules = rules_for("screening")
    outside = {"fit": {"meets_requirements": False}}
    assert rules.recommend(95, 60, outside) == Recommendation.NOT_RECOMMENDED
    assert rules.recommend(95, 60, {"fit": {"meets_requirements": True}}) == Recommendation.ADVANCE
    assert rules.recommend(95, 60) == Recommendation.ADVANCE


def test_a_placeholder_instead_of_a_fact_is_not_shown():
    keys = [row["key"] for row in fit.check(ROLE, facts(availability="unknown", current_role="Not stated"))["checks"]]
    assert "availability" not in keys and "current_role" not in keys
