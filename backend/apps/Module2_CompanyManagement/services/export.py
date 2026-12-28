"""A company's own data as one JSON document (the "Your data" export in company settings).

Everything the company itself entered or received: the profile, the team and invitations, every job with its form, every
application with its answers, status history and notes, and the communities. Files (CVs, uploads) are listed by name
only, never included, and nothing about other companies or platform internals is read. Modules 3, 4 and 12 depend on
this app, so they are imported inside the function, as the dashboard does.
"""
from django.utils import timezone

from ..models import CompanyMember, StaffInvitation
from .profile import profile_completion


def _iso(value):
    return value.isoformat() if value else None


def build_export(company):
    from apps.Module3_JobPosting.models import JobPosting
    from apps.Module4_ApplicationManagement.models import Application
    from apps.Module12_Communities.models import Community

    members = CompanyMember.objects.filter(company=company).select_related("user").order_by("joined_at")
    invitations = StaffInvitation.objects.filter(company=company).order_by("-created_at")
    jobs = JobPosting.objects.filter(company=company).prefetch_related("custom_fields").order_by("-created_at")
    applications = (
        Application.objects.filter(job__company=company)
        .select_related("job")
        .prefetch_related("status_history__changed_by", "notes__author", "files")
        .order_by("-submitted_at")
    )
    communities = Community.objects.filter(company=company).order_by("-created_at")

    return {
        "exported_at": _iso(timezone.now()),
        "company": {
            "name": company.name, "industry": company.industry, "official_email": company.official_email,
            "contact_phone": company.contact_phone, "website": company.website, "description": company.description,
            "headquarters": company.headquarters, "company_size": company.company_size, "status": company.status,
            "primary_color": company.primary_color, "secondary_color": company.secondary_color,
            "profile_completion": profile_completion(company), "created_at": _iso(company.created_at),
        },
        "team": [
            {"full_name": m.user.full_name, "email": m.user.email, "role": m.role, "job_title": m.job_title, "is_active": m.is_active, "joined_at": _iso(m.joined_at)}
            for m in members
        ],
        "invitations": [
            {"email": i.email, "full_name": i.full_name, "role": i.role, "status": i.status, "created_at": _iso(i.created_at), "expires_at": _iso(i.expires_at)}
            for i in invitations
        ],
        "jobs": [
            {
                "id": str(job.pk), "title": job.title, "department": job.department, "status": job.status, "employment_type": job.employment_type,
                "work_mode": job.work_mode, "location": job.location, "description": job.description, "responsibilities": job.responsibilities,
                "required_skills": job.required_skills, "soft_skills": job.soft_skills, "min_experience_years": job.min_experience_years,
                "education_level": job.education_level, "salary_min": job.salary_min, "salary_max": job.salary_max,
                "salary_currency": job.salary_currency, "openings": job.openings, "deadline": _iso(job.deadline),
                "published_at": _iso(job.published_at), "closed_at": _iso(job.closed_at), "created_at": _iso(job.created_at),
                "form": [{"key": f.key, "label": f.label, "type": f.field_type, "required": f.required, "options": f.options} for f in job.custom_fields.all()],
            }
            for job in jobs
        ],
        "applications": [
            {
                "reference": a.reference, "job_id": str(a.job_id), "job_title": a.job.title, "full_name": a.full_name, "email": a.email,
                "phone": a.phone, "education_level": a.education_level, "institution": a.institution, "graduation_year": a.graduation_year,
                "status": a.status, "submitted_at": _iso(a.submitted_at), "answers": a.answers,
                "files": [{"field": f.field_key, "name": f.original_name} for f in a.files.all()] + ([{"field": "resume", "name": a.resume_original_name}] if a.resume else []),
                "status_history": [
                    {"from": h.from_status, "to": h.to_status, "by": h.changed_by.full_name if h.changed_by else None, "note": h.note, "at": _iso(h.changed_at)}
                    for h in a.status_history.all()
                ],
                "notes": [{"text": n.text, "by": n.author.full_name if n.author else None, "at": _iso(n.created_at)} for n in a.notes.all()],
            }
            for a in applications
        ],
        "communities": [
            {"name": c.name, "description": c.description, "join_mode": c.join_mode, "status": c.status, "member_count": c.member_count, "created_at": _iso(c.created_at)}
            for c in communities
        ],
    }
