"""The snapshot an interview is built from, taken once at invite time.

It holds everything the company wrote when posting the role, and everything the candidate gave: the application form
(including the answers to the role's own questions), the profile, the structured CV and the CV text. The CV text is
redacted (contact details and the name replaced); the candidate's first name is kept apart so the live interviewer can
greet them, and the scoring prompts never receive it. No email or phone number is ever stored here.
"""
import logging
from pathlib import Path

from apps.Module5_Foundation.redact import redact_pii

logger = logging.getLogger(__name__)
DESCRIPTION_MAX = 4000
CV_TEXT_MAX = 6000
ANSWER_MAX = 300


def seniority_band(min_experience_years):
    """junior up to 1 year, mid up to 4, senior from 5 (Module 8 may refine this)."""
    years = min_experience_years or 0
    return "junior" if years <= 1 else "mid" if years <= 4 else "senior"


def _cv_summary(application):
    analysis = getattr(application, "cv_analysis", None)
    if analysis is None or analysis.status != "completed" or not analysis.parsed:
        return {}
    parsed, names = analysis.parsed, [application.full_name]
    return {
        "technical_skills": [str(s)[:60] for s in (parsed.get("technical_skills") or [])[:30]],
        "soft_skills": [str(s)[:60] for s in (parsed.get("soft_skills") or [])[:15]],
        "education": [
            {"degree": str(e.get("degree", ""))[:100], "level": e.get("level", "")} for e in (parsed.get("education") or [])[:5]
        ],
        "experience": [
            {"role": str(e.get("role", ""))[:100], "summary": redact_pii(str(e.get("summary", ""))[:400], names)}
            for e in (parsed.get("experience") or [])[:8]
        ],
        "total_experience_years": parsed.get("total_experience_years") or 0,
    }


def _profile(application):
    """What the application form and, when the applicant has an account, their profile say. No name or contact details."""
    profile = {
        "education_level": application.get_education_level_display() if application.education_level else "",
        "institution": (application.institution or "")[:200],
        "graduation_year": application.graduation_year or "",
    }
    account = getattr(application.candidate_user, "candidate_profile", None) if application.candidate_user_id else None
    if account is not None:
        profile.update(
            headline=(account.headline or "")[:150], target_role=(account.target_role or "")[:100],
            experience_level=account.experience_level or "", skills=[str(s)[:60] for s in (account.skills or [])[:30]],
            bio=redact_pii((account.bio or "")[:400], [application.full_name]),
        )  # fmt: skip
    return profile


def _answers(application):
    """The answers to the role's own application questions, as label and text. Files are left out."""
    rows = []
    for field in application.job.custom_fields.order_by("order"):
        if field.field_type == "file":
            continue
        value = (application.answers or {}).get(field.key)
        if value in (None, "", []):
            continue
        text = ", ".join(map(str, value)) if isinstance(value, list) else str(value)
        rows.append({"label": field.label[:150], "answer": redact_pii(text[:ANSWER_MAX], [application.full_name])})
    return rows[:30]


def _cv_text(application):
    """The CV as text, redacted, so the interviewer can ask about anything in it. Empty when it cannot be read."""
    if not application.resume:
        return ""
    from apps.Module1_Authentication.resume import extract_resume_text

    try:
        with application.resume.open("rb") as handle:
            text = extract_resume_text(handle, Path(application.resume.name).suffix.lower())
    except (OSError, ValueError):
        logger.info("The CV could not be read for the interview snapshot")
        return ""
    return redact_pii(" ".join(text.split())[:CV_TEXT_MAX * 2], [application.full_name])[:CV_TEXT_MAX]


def _job(job):
    """Everything the company wrote when posting the role."""
    return {
        "job_title": job.title,
        "company_name": job.company.name,
        "department": job.department or "",
        "description": (job.description or "")[:DESCRIPTION_MAX],
        "responsibilities": (job.responsibilities or "")[:DESCRIPTION_MAX],
        "employment_type": job.employment_type or "",
        "work_mode": job.work_mode or "",
        "location": (job.location or "")[:200],
        "required_skills": [str(s)[:60] for s in (job.required_skills or [])[:40]],
        "soft_skills": [str(s)[:60] for s in (job.soft_skills or [])[:20]],
        "min_experience_years": job.min_experience_years or 0,
        "education_level": job.education_level or "none",
        "salary_min": job.salary_min,
        "salary_max": job.salary_max,
        "salary_currency": job.salary_currency or "",
        "openings": job.openings or 1,
        "seniority_band": seniority_band(job.min_experience_years),
    }


def build_context(application):
    return {
        **_job(application.job),
        "profile": _profile(application),
        "candidate_first_name": (application.full_name or "").split(" ")[0][:40],
        "answers": _answers(application),
        "cv_summary": _cv_summary(application),
        "cv_text": _cv_text(application),
    }
