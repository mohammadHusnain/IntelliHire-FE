"""Emails the candidate gets about their applications. Links are credentials, so these emails are marked sensitive."""
from apps.common.email_design import compose, links, note, text, when
from apps.common.mail import send_email_on_commit
from apps.Module4_ApplicationManagement.emails import tracking_url
from apps.Module7_Interviews.services.notices import interview_blocks


def send_tracking_links(email, entries):
    """One email listing a fresh tracking link for every application made with this address. `entries`: (application, raw token)."""
    rows = [
        (f"{application.job.title} at {application.job.company.name}", f"Reference {application.reference}", tracking_url(raw))
        for application, raw in entries
    ]
    send_email_on_commit(
        to=email,
        subject="Your application tracking links",
        kind="tracking_links",
        sensitive=True,
        **compose(
            picture="tracking",
            heading="Your application links",
            preview="Follow each of your applications, no account needed.",
            blocks=[
                text("You asked for the links to follow your applications. Here they are."),
                links("Follow this application", rows),
                note("These links are private", "They replace any earlier ones. If you did not ask for this, you can ignore this email."),
            ],
            reason=f"You received this email because someone asked for the application links of {email}.",
        ),
    )


def send_interview_reminder(session, raw_token):
    """48 hours before an unstarted interview expires: the deadline and a link that replaces the earlier one."""
    application = session.application
    company, kind = application.job.company.name, session.get_kind_display().lower()
    send_email_on_commit(
        to=application.email,
        subject=f"Reminder: your {kind} interview for {session.role_title}",
        kind="interview_reminder",
        sensitive=True,
        related=session,
        **compose(
            picture="interview-reminder",
            heading="Your interview is still waiting",
            name=application.full_name,
            preview=f"Please start before {when(session.expires_at)}.",
            blocks=[
                text(f"Your {kind} interview for {session.role_title} at {company} has not been started yet. There is still time."),
                *interview_blocks(session, raw_token),
                note("Use this link", "It replaces the one in the earlier email. It is private, please do not share it."),
            ],
            company=application.job.company,
            reason=f"You received this email because {company} invited you to an interview.",
        ),
    )
