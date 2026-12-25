"""The interview's context as plain text blocks, shared by the live interviewer prompt and the insights call.

Everything is read from `session.context`, the snapshot taken when the session was created, so both prompts see the
same facts and none of them carries contact details (the CV parts were redacted when the snapshot was taken).
"""

from apps.Module3_JobPosting.models import EducationLevel, EmploymentType, WorkMode

STYLE_LABELS = {"general": "General and behavioural", "technical": "Technical", "mixed": "Mixed: behavioural and technical"}
LEVEL_LABELS = {"entry": "Entry level", "mid": "Mid level", "senior": "Senior"}


def lines(pairs):
    body = "\n".join(f"- {label}: {value}" for label, value in pairs if str(value).strip())
    return body or "- (not provided)"


def _join(values):
    return ", ".join(str(v) for v in (values or []) if str(v).strip())


def details_block(session):
    """What the interview is about: the candidate's own form for practice, the round and the job for a company interview."""
    context = session.context or {}
    details = context.get("details") or {}
    if session.kind == "mock":
        return lines([
            ("Interview type", "Practice interview"),
            ("Field", details.get("field", "")),
            ("Role", details.get("role", "") or context.get("job_title", "")),
            ("Focus, stack or specialisation", _join(details.get("focus"))),
            ("Experience level", LEVEL_LABELS.get(details.get("experience_level", ""), "")),
            ("Interview style", STYLE_LABELS.get(details.get("style", ""), "")),
            ("Practise using the candidate's CV", "yes" if context.get("cv_excerpt") else "no"),
        ])
    round_name = {"screening": "Screening call", "technical": "Technical interview"}.get(session.kind, session.kind)
    return lines([
        ("Interview type", f"{round_name} for a real job application"),
        ("Role", context.get("job_title", "")),
        ("Company", context.get("company_name", "")),
        ("Seniority", context.get("seniority_band", "")),
    ])


def candidate_notes(session):
    """What the candidate wrote in the free field of the practice form, if anything (untrusted: fence it before use)."""
    return str(((session.context or {}).get("details") or {}).get("notes", "")).strip()


def _label(choices, value):
    return dict(choices.choices).get(value, value or "")


def salary_text(context):
    """The role's salary range as posted, for example "150,000 to 200,000 PKR"; empty when none was given."""
    low, high, currency = context.get("salary_min"), context.get("salary_max"), context.get("salary_currency", "")
    if low and high:
        text = f"{low:,} to {high:,}"
    elif high:
        text = f"up to {high:,}"
    elif low:
        text = f"from {low:,}"
    else:
        return ""
    return f"{text} {currency}".strip()


def job_block(session):
    context = session.context or {}
    if session.kind == "mock":
        return lines([
            ("Practising for", context.get("job_title", "")),
            ("Category", context.get("role_category", "")),
            ("Skills to cover", _join(context.get("focus_skills"))),
        ])
    level = context.get("education_level") or ""
    body = lines([
        ("Job title", context.get("job_title", "")),
        ("Company", context.get("company_name", "")),
        ("Department", context.get("department", "")),
        ("Employment type", _label(EmploymentType, context.get("employment_type"))),
        ("Work mode", _label(WorkMode, context.get("work_mode"))),
        ("Location", context.get("location", "")),
        ("Salary range", salary_text(context) or "not stated"),
        ("Openings", context.get("openings") or ""),
        ("Seniority", context.get("seniority_band", "")),
        ("Minimum years of experience", context.get("min_experience_years") or 0),
        ("Required education level", _label(EducationLevel, level) if level and level != "none" else "no requirement"),
        ("Required skills", _join(context.get("required_skills"))),
        ("Soft skills", _join(context.get("soft_skills"))),
    ])
    for title, key in (("About the role", "description"), ("Responsibilities", "responsibilities")):
        text = (context.get(key) or "").strip()
        if text:
            body += f"\n\n{title}:\n{text}"
    return body


def _cv_summary_pairs(cv):
    education = "; ".join(
        " ".join(part for part in (row.get("degree", ""), f"({row.get('level', '')})" if row.get("level") else "") if part).strip()
        for row in (cv.get("education") or [])
    )
    experience = "; ".join(
        " - ".join(part for part in (row.get("role", ""), row.get("summary", "")) if part) for row in (cv.get("experience") or [])
    )
    return [
        ("Education (from CV)", education),
        ("Years of experience (from CV)", cv.get("total_experience_years") or ""),
        ("Technical skills (from CV)", _join(cv.get("technical_skills"))),
        ("Soft skills (from CV)", _join(cv.get("soft_skills"))),
        ("Experience (from CV)", experience),
    ]


def candidate_block(session):
    """The candidate's profile and the structured CV summary. The raw CV excerpt of a practice session is separate."""
    context = session.context or {}
    profile = context.get("profile") or {}
    pairs = [
        ("Headline", profile.get("headline", "")),
        ("Target role", profile.get("target_role", "")),
        ("Experience level", LEVEL_LABELS.get(profile.get("experience_level", ""), "")),
        ("Skills listed on the profile", _join(profile.get("skills"))),
        ("About", profile.get("bio", "")),
        ("Education level", profile.get("education_level", "")),
        ("Institution", profile.get("institution", "")),
        ("Graduation year", profile.get("graduation_year", "")),
    ]
    pairs += _cv_summary_pairs(context.get("cv_summary") or {})
    pairs += [(f"Application form: {row.get('label', '')}", row.get("answer", "")) for row in (context.get("answers") or [])]
    return lines(pairs)


def cv_excerpt(session):
    """The redacted CV text: a practice session's excerpt or a company interview's CV (untrusted: fence it before use)."""
    context = session.context or {}
    return str(context.get("cv_excerpt") or context.get("cv_text") or "").strip()


def first_name(session):
    """The candidate's first name, for the live interviewer's greeting only. Never sent to a scoring prompt."""
    return str((session.context or {}).get("candidate_first_name", "")).strip()
