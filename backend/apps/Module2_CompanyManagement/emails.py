from urllib.parse import urlencode

from apps.common.choices import MemberRole
from apps.common.email_design import button, compose, facts, note, quote, site_url, steps, text
from apps.common.mail import send_email_on_commit

ROLE_LABELS = {
    MemberRole.ADMIN: "Admin",
    MemberRole.HR_MANAGER: "HR manager",
    MemberRole.RECRUITER: "Recruiter",
    MemberRole.VIEWER: "Viewer",
}


def _registered_by(company):
    return f"You received this email because you registered {company.name} on IntelliHire."


def send_registration_received_email(user, company):
    send_email_on_commit(
        to=user.email,
        subject="IntelliHire registration received",
        kind="company_registration_received",
        **compose(
            heading="We received your registration",
            name=user.full_name,
            preview=f"What happens next with the registration for {company.name}.",
            blocks=[
                text(f"Thank you for registering {company.name} on IntelliHire. Our team checks every company before it can post jobs."),
                facts(("Company", company.name), ("Industry", company.industry), ("Company email", company.official_email), ("Status", "Waiting for review")),
                steps(
                    "What happens next",
                    "Verify your email address with the code we sent you in a separate email.",
                    "Our team reviews your company details.",
                    "We email you the decision. You can log in once the company is approved.",
                ),
            ],
            reason=_registered_by(company),
        ),
    )


def _to_each_platform_admin(*, subject, heading, intro, company):
    from apps.Module1_Authentication.models import User

    message = compose(
        heading=heading,
        preview=intro,
        blocks=[
            text(intro),
            facts(("Company", company.name), ("Industry", company.industry), ("Company email", company.official_email), ("Website", company.website)),
            button("Review the company", site_url("/admin/companies")),
        ],
        reason="You received this email because you are a platform administrator of IntelliHire.",
    )
    admins = User.objects.filter(role="platform_admin", status="active").values_list("email", flat=True)
    for email in admins:
        send_email_on_commit(to=email, subject=subject, kind="company_review_request", **message)


def send_new_company_to_platform_admins(company):
    _to_each_platform_admin(
        subject=f"New company awaiting review: {company.name}",
        heading="A new company is waiting for review",
        intro=f"{company.name} registered and is waiting for your decision.",
        company=company,
    )


def send_company_resubmitted_to_platform_admins(company):
    _to_each_platform_admin(
        subject=f"Company resubmitted for review: {company.name}",
        heading="A company sent its registration again",
        intro=f"{company.name} corrected its registration and is waiting for your decision again.",
        company=company,
    )


def send_company_approved_email(user, company):
    send_email_on_commit(
        to=user.email,
        subject=f"{company.name} has been approved on IntelliHire",
        kind="company_approved",
        **compose(
            heading="Your company is approved",
            name=user.full_name,
            preview=f"You can now log in and start hiring for {company.name}.",
            blocks=[
                text(f"{company.name} has been approved. You can log in and start hiring."),
                button("Log in to IntelliHire", site_url("/login")),
                steps(
                    "To get started",
                    "Complete your company profile, so candidates know who you are.",
                    "Invite your team and give each person a role.",
                    "Post your first job.",
                ),
            ],
            reason=_registered_by(company),
        ),
    )


def send_company_rejected_email(user, company):
    send_email_on_commit(
        to=user.email,
        subject=f"Your IntelliHire registration for {company.name} was not approved",
        kind="company_rejected",
        **compose(
            heading="Your registration was not approved",
            name=user.full_name,
            preview="See the reason, correct your details and send them again.",
            blocks=[
                text(f"We reviewed the registration for {company.name} and could not approve it this time."),
                quote("Reason", company.rejection_reason),
                text("You can correct your details and submit them again. Our team will then take another look."),
                button("Correct and resubmit", site_url("/resubmit-company")),
            ],
            reason=_registered_by(company),
        ),
    )


def send_invitation_email(invitation, raw_token):
    company = invitation.company.name
    send_email_on_commit(
        to=invitation.email,
        subject=f"You are invited to join {company} on IntelliHire",
        kind="staff_invitation",
        sensitive=True,
        related=invitation,
        **compose(
            heading=f"Join {company} on IntelliHire",
            name=invitation.full_name,
            preview=f"{company} invited you to its hiring team.",
            blocks=[
                text(f"{company} invited you to join its hiring team on IntelliHire. Accept the invitation and set your password to begin."),
                button("Accept the invitation", site_url("/accept-invite?" + urlencode({"token": raw_token}))),
                facts(
                    ("Company", company),
                    ("Your role", ROLE_LABELS[invitation.role]),
                    ("Your login email", invitation.email),
                    ("Accept before", f"{invitation.expires_at:%d %B %Y} (UTC)"),
                    ("Can be used", "Once"),
                ),
                note("Keep this link private", f"It is only for you. If you do not know {company}, you can ignore this email."),
            ],
            company=company,
            reason=f"You received this email because {company} invited {invitation.email} to its team.",
        ),
    )
