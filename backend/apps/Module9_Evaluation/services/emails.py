"""The candidate's decision email. Plain, respectful wording, never a score, a note or the name of an HR user.
Module 10 may refine the wording (P2-6); this keeps the rules it will inherit: no scores, neutral rejections."""
from apps.common.email_design import card, compose, text, ticket
from apps.common.mail import send_email_on_commit

from ..models import Decision


def send_decision_email(application, decision):
    job, company = application.job, application.job.company.name
    subject, picture, heading, paragraphs = {
        Decision.SELECTED: (
            "Decision",
            "decision-selected",
            "You have been selected",
            (
                f"We are pleased to let you know that you have been selected for the {job.title} position at {company}. Congratulations.",
                "The recruiting team will contact you about the next steps.",
            ),
        ),
        Decision.REJECTED: (
            "Decision",
            "decision-letter",
            "A decision on your application",
            (
                f"Thank you for the time and care you put into your application for {job.title} at {company}.",
                "After careful consideration we have decided not to move forward with your application.",
                "We appreciate your interest and wish you every success.",
            ),
        ),
        Decision.ON_HOLD: (
            "Update",
            "decision-on-hold",
            "Your application is on hold",
            (
                f"Your application for {job.title} at {company} is on hold for now.",
                "We will be in touch as soon as there is an update. You do not need to do anything.",
            ),
        ),
    }[decision]
    reference = ("Application reference", application.reference)
    if decision == Decision.SELECTED:
        about = ticket(job.title, company, reference, ("Decision", "Selected"))
    else:
        held = "On hold" if decision == Decision.ON_HOLD else ""
        about = card(job.title, company, reference, letter=company, colour=job.company.primary_color, chip=held)
    send_email_on_commit(
        to=application.email,
        subject=f"{subject} on your application: {job.title} at {company}",
        kind="application_decision",
        related=application,
        **compose(
            picture=picture,
            heading=heading,
            name=application.full_name,
            preview=f"About your application for {job.title} at {company}.",
            blocks=[
                text(*paragraphs),
                about,
                text(f"If you have any questions, please contact the recruiting team at {company} and mention the reference above."),
            ],
            company=job.company,
            reason=f"You received this email because you applied for a job at {company}.",
        ),
    )
