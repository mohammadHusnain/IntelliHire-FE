from urllib.parse import urlencode

from django.conf import settings
from django.utils import timezone

from apps.common.email_design import button, code, compose, duration, facts, note, site_url, text, when
from apps.common.mail import send_email_on_commit

from . import tokens


def send_verification_email(user):
    lifetime = duration(settings.EMAIL_OTP_MAX_AGE_SECONDS)
    send_email_on_commit(
        to=user.email,
        subject="Your IntelliHire verification code",
        kind="email_verification",
        sensitive=True,
        **compose(
            heading="Confirm your email address",
            name=user.full_name,
            preview=f"Enter the code to activate your account. It works for {lifetime}.",
            blocks=[
                text("Thank you for joining IntelliHire. Enter this code on the verification page to activate your account."),
                code(tokens.make_verification_otp(user)),
                facts(("Account", user.email), ("Valid for", lifetime), ("Can be used", "Once")),
                note(
                    "Did not create an account?",
                    "You can ignore this email. The account cannot be used without this code, so do not share it with anyone.",
                ),
            ],
            reason=f"You received this email because {user.email} was used to create an IntelliHire account.",
        ),
    )


def send_password_reset_email(user):
    uid, token = tokens.make_reset_credentials(user)
    lifetime = duration(settings.PASSWORD_RESET_TIMEOUT)
    send_email_on_commit(
        to=user.email,
        subject="Reset your IntelliHire password",
        kind="password_reset",
        sensitive=True,
        **compose(
            heading="Reset your password",
            name=user.full_name,
            preview=f"Choose a new password. The link works for {lifetime}.",
            blocks=[
                text("We received a request to reset the password of your IntelliHire account. You can choose a new one below."),
                button("Choose a new password", site_url("/reset-password?" + urlencode({"uid": uid, "token": token}))),
                facts(
                    ("Account", user.email),
                    ("Requested", when(timezone.now())),
                    ("Link valid for", lifetime),
                    ("Can be used", "Once"),
                ),
                note(
                    "Did not ask for this?",
                    "Ignore this email and your password stays the same. Do not forward it: anyone with the link can change your password.",
                ),
            ],
            reason=f"You received this email because someone asked to reset the password for {user.email}.",
        ),
    )
