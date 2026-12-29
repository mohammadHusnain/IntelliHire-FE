"""Who hears about what: HR notifications and the candidate's invitation. Ids and codes only in payloads and events."""
from apps.common.choices import MemberRole, UserStatus
from apps.common.email_design import button, compose, deadline, note, stages, steps, text, tiles, when
from apps.common.mail import send_email_on_commit
from apps.Module2_CompanyManagement.models import CompanyMember
from apps.Module5_Foundation.notifications import notify, notify_many

from ..models import FINISHED_STATUSES, SessionKind
from .links import interview_url

NOTIFY_ROLES = (MemberRole.ADMIN, MemberRole.HR_MANAGER, MemberRole.RECRUITER)
AI_DISCLAIMER = (
    "This interview is assisted by AI. Any score or summary is a recommendation for the recruiting team: "
    "people make every hiring decision."
)


def estimated_minutes(session):
    """How long the candidate should set aside.

    A live call has an exact length, so say that. The typed flow can only be estimated from how many
    questions are planned.
    """
    from .kinds import rules_for

    rules = rules_for(session.kind)
    if getattr(rules, "live", False):
        from ..live.prompts import live_seconds

        return max(1, round(live_seconds(rules) / 60))
    return max(5, round(session.question_target * 2.5))


def hr_user_ids(company_id):
    return list(
        CompanyMember.objects.filter(
            company_id=company_id, is_active=True, role__in=NOTIFY_ROLES, user__status=UserStatus.ACTIVE
        ).values_list("user_id", flat=True)
    )


def application_link(session):
    return f"/company/candidates/{session.application_id}"


def notify_hr(session, kind, title, body=""):
    """Tell the company's recruiters about one interview, linking to the candidate's page. Mock interviews have no company."""
    if not session.application_id:
        return 0
    return notify_many(
        hr_user_ids(session.application.job.company_id), kind, title, body, link=application_link(session),
        payload={"session_id": str(session.pk), "application_id": str(session.application_id), "kind": session.kind},
    )  # fmt: skip


def is_call(session):
    from .kinds import rules_for

    return getattr(rules_for(session.kind), "live", False)


def _stages(session):
    """The same four stages the candidate sees on the tracking page, seen from this interview."""
    technical = session.kind == SessionKind.TECHNICAL
    screened = technical and session.application.interviews.filter(kind=SessionKind.SCREENING, status__in=FINISHED_STATUSES).exists()
    return stages(
        ("CV review", "done"),
        ("Screening interview", ("done" if screened else "skipped") if technical else "current"),
        ("Technical interview", "current" if technical else "waiting"),
        ("Decision", "waiting"),
    )


def interview_blocks(session, raw_token):
    """What a candidate needs before starting, the same in the invitation and in the reminder."""

    minutes = estimated_minutes(session)
    length = f"about {minutes} minute{'' if minutes == 1 else 's'}"
    if is_call(session):
        format_name, how = "Spoken call", [
            "You talk with an AI interviewer. Speak naturally and it replies out loud.",
            f"It takes {length} and ends by itself when the time is up.",
            "You need a working microphone and a quiet place. Headphones help.",
            "What you say is transcribed for the hiring team. A person reviews the result.",
        ]
    else:
        format_name, how = f"{session.question_target} written questions", [
            "You read each question and type your answer.",
            f"It takes {length}. You can pause and come back with the same link.",
        ]
    return [
        deadline("Please start before", session.expires_at),
        tiles(("Format", format_name), ("Time needed", length.capitalize()), ("Account", "Not needed")),
        button("Start the interview", interview_url(raw_token)),
        _stages(session),
        steps("How it works", *how),
    ]


def send_invitation(session, raw_token):
    """The only place the raw token is used: the link in the candidate's email (marked sensitive, wiped after sending)."""
    application = session.application
    company = application.job.company.name
    kind = session.get_kind_display().lower()
    send_email_on_commit(
        to=application.email,
        subject=f"Your {kind} interview for {session.role_title} at {company}",
        kind="interview_invitation",
        sensitive=True,
        related=session,
        **compose(
            picture=f"interview-{session.kind}" if is_call(session) else "interview-written",
            heading=f"You are invited to a {kind} interview",
            name=application.full_name,
            preview=f"{session.role_title} at {company}. Please start before {when(session.expires_at)}.",
            blocks=[
                text(f"{company} would like to invite you to a {kind} interview for {session.role_title}. You can start whenever you are ready."),
                *interview_blocks(session, raw_token),
                note("How AI is used", AI_DISCLAIMER),
                note("Keep this link private", "It opens your interview. Please do not share it."),
            ],
            company=application.job.company,
            reason=f"You received this email because you applied for a job at {company}.",
        ),
    )
    if session.candidate_user_id:
        notify(
            session.candidate_user, "interview_invited", f"Interview invitation: {session.role_title}",
            f"{company} invited you to an interview. Open the link in your email to start.",
        )  # fmt: skip
