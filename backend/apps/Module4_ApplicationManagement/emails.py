from apps.common.email_design import button, compose, note, site_url, stages, text, ticket, when
from apps.common.mail import send_email_on_commit


def tracking_url(raw_token):
    return site_url(f"/track/{raw_token}")


def send_application_received(application, raw_tracking_token=""):
    """Confirmation to the applicant (FR-32, TC-21): job title, company, submission time and reference."""
    job, company = application.job, application.job.company.name
    follow = [
        text("You can follow your application any time, no account needed."),
        button("Follow your application", tracking_url(raw_tracking_token)),
        note("Keep this link private", "Anyone with the link can see the progress of your application, so please do not share it."),
    ]
    send_email_on_commit(
        to=application.email,
        subject=f"Application received: {job.title} at {company}",
        kind="application_received",
        sensitive=bool(raw_tracking_token),
        related=application,
        **compose(
            picture="application-received",
            heading="We received your application",
            name=application.full_name,
            preview=f"{job.title} at {company}. Your reference is {application.reference}.",
            blocks=[
                text(f"Thank you for applying for {job.title} at {company}. Your application has reached the recruiting team."),
                ticket(job.title, company, ("Reference", application.reference), ("Submitted", when(application.submitted_at))),
                stages(("CV review", "current"), ("Screening interview", "waiting"), ("Technical interview", "waiting"), ("Decision", "waiting")),
                text("Keep the reference number if you need to contact the company about your application."),
                *(follow if raw_tracking_token else []),
            ],
            company=job.company,
            reason=f"You received this email because you applied for a job at {company}.",
        ),
    )
