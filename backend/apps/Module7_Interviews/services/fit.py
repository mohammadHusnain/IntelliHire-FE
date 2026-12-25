"""Does what the screening call established fit what the role requires? Plain code, no model.

The insights call reads the facts out of the transcript (`rubrics.SCREENING_FACTS_SCHEMA`); this compares them with the
role as it was posted (the session snapshot). A failed check means the candidate is outside the role's requirements,
for example a salary expectation above the posted maximum, and the screening is then not recommended whatever the
interview score (`kinds.ScreeningRules.recommend`), so no technical invitation follows. Something the call did not
establish is `unknown`, which never fails a candidate.
"""
from .briefing import salary_text

PASS, FAIL, UNKNOWN, INFO = "pass", "fail", "unknown", "info"
LEVELS = ("none", "intermediate", "bachelor", "master", "phd")
LEVEL_NAMES = {"intermediate": "intermediate", "bachelor": "a bachelor's degree", "master": "a master's degree", "phd": "a PhD"}
WORK_MODES = {"onsite": "on-site", "remote": "remote", "hybrid": "hybrid"}
NOT_STATED = {"unknown", "not stated", "not mentioned", "none", "n/a", "na", "null"}
EMPLOYMENT = {"full_time": "full time", "part_time": "part time", "internship": "an internship", "contract": "a contract"}


def _row(key, label, status, detail):
    return {"key": key, "label": label, "status": status, "detail": detail}


def _money(value, currency):
    return f"{int(round(value)):,} {currency}".strip()


def _salary(context, facts):
    low, high, currency = context.get("salary_min"), context.get("salary_max"), context.get("salary_currency", "")
    if not (low or high):
        return None
    expected, stated = facts.get("expected_salary"), (facts.get("expected_salary_stated") or "").strip()
    budget = salary_text(context)
    if expected is None:
        return _row("salary", "Salary expectation", UNKNOWN, f"Not established in the call. Budget: {budget}.")
    said = f' (said: "{stated}")' if stated else ""
    if high and expected > high:
        return _row("salary", "Salary expectation", FAIL, f"Expects {_money(expected, currency)}{said}, above the maximum of {_money(high, currency)}.")
    return _row("salary", "Salary expectation", PASS, f"Expects {_money(expected, currency)}{said}, within the budget of {budget}.")


def _yes_no(key, label, answer, requirement):
    if not requirement:
        return None
    if answer == "yes":
        return _row(key, label, PASS, f"Confirmed: {requirement}.")
    if answer == "no":
        return _row(key, label, FAIL, f"Cannot meet: {requirement}.")
    return _row(key, label, UNKNOWN, f"Not established in the call: {requirement}.")


def _work_requirement(context):
    mode = WORK_MODES.get(context.get("work_mode") or "")
    if not mode:
        return ""
    location = context.get("location") or ""
    return f"{mode} work" + (f" in {location}" if location and mode != "remote" else "")


def _experience(context, facts):
    need = context.get("min_experience_years") or 0
    if not need:
        return None
    years = facts.get("years_experience")
    if years is None:
        return _row("experience", "Experience", UNKNOWN, f"Not established in the call. The role needs {need}+ years.")
    status = FAIL if years < need else PASS
    return _row("experience", "Experience", status, f"{years:g} years stated; the role needs {need}+.")


def _education(context, facts):
    need = context.get("education_level") or "none"
    if need not in LEVELS or need == "none":
        return None
    have = facts.get("highest_education") or "unknown"
    if have not in LEVELS:
        return _row("education", "Education", UNKNOWN, f"Not established in the call. The role needs {LEVEL_NAMES[need]}.")
    status = FAIL if LEVELS.index(have) < LEVELS.index(need) else PASS
    stated = LEVEL_NAMES.get(have, "no formal qualification")
    return _row("education", "Education", status, f"Has {stated}; the role needs {LEVEL_NAMES[need]}.")


def check(context, facts):
    """The fit of one screening: {"checks": [...], "meets_requirements": bool, "facts": {...}}."""
    context, facts = context or {}, facts or {}
    rows = [
        _salary(context, facts),
        _yes_no("work_arrangement", "Work arrangement", facts.get("work_arrangement_ok"), _work_requirement(context)),
        _yes_no("employment_type", "Employment type", facts.get("employment_type_ok"), EMPLOYMENT.get(context.get("employment_type") or "", "")),
        _experience(context, facts),
        _education(context, facts),
    ]
    if facts.get("graduation_year"):
        rows.append(_row("graduation_year", "Graduation year", INFO, str(facts["graduation_year"])))
    for key, label in (("availability", "Availability"), ("current_role", "Current role")):
        value = str(facts.get(key) or "").strip()
        if value and value.lower() not in NOT_STATED:
            rows.append(_row(key, label, INFO, value))
    rows = [row for row in rows if row]
    return {"checks": rows, "meets_requirements": not any(row["status"] == FAIL for row in rows), "facts": facts}
