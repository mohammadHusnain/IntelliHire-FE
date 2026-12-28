import pytest
from django.core import mail
from django.test import override_settings

from apps.common import email_design as design
from apps.common.mail import send_email_on_commit

BLOCKS = [
    design.text("First paragraph.", "", "Second paragraph."),
    design.button("Open it", "https://app.example/x?a=1&b=2"),
    design.code("482913"),
    design.facts(("Role", "Developer"), ("Website", "")),
    design.steps("Next", "One", "Two"),
    design.quote("Reason", "Line one\nLine two"),
    design.quote("Message", ""),
    design.links("Follow", [("Developer at Acme", "Reference APP-1", "https://app.example/track/one")]),
    design.note("Keep it private", "Do not share it."),
]


def composed(**changes):
    return design.compose(**{"heading": "A heading", "name": "Sara", "preview": "The preview", "blocks": BLOCKS, "reason": "Why you got it.", **changes})


def test_both_versions_carry_the_same_content():
    message = composed()
    for piece in ("Hello Sara,", "First paragraph.", "Second paragraph.", "Open it", "482913", "Developer", "One", "Two", "Line two", "Reference APP-1",
                  "https://app.example/track/one", "Do not share it.", "Why you got it."):  # fmt: skip
        assert piece in message["body"] and piece in message["html_body"], piece
    assert "https://app.example/x?a=1&b=2" in message["body"]
    assert 'href="https://app.example/x?a=1&amp;b=2"' in message["html_body"]
    # Rows and boxes with nothing in them are left out of both.
    assert "Website" not in message["body"] + message["html_body"] and "Message" not in message["body"] + message["html_body"]


def test_words_typed_by_people_cannot_add_html():
    attack = '<script>alert(1)</script><a href="https://bad.example">x</a>'
    html = composed(
        heading=attack, name=attack, preview=attack, reason=attack, company=attack,
        blocks=[design.text(attack), design.facts((attack, attack)), design.quote(attack, attack), design.steps(attack, attack), design.note(attack, attack),
                design.links(attack, [(attack, attack, "https://app.example/")]), design.button(attack, "https://app.example/")],
    )["html_body"]  # fmt: skip
    assert "<script" not in html and 'href="https://bad.example"' not in html


def test_nothing_in_the_message_is_downloaded():
    html = composed()["html_body"]
    assert 'src="cid:intellihire-logo"' in html
    assert html.count("src=") == 1 and "url(" not in html and "<link" not in html


@pytest.mark.parametrize(
    ("sender", "shown"),
    [("IntelliHire <help@example.com>", "help@example.com"), ("IntelliHire <no-reply@example.com>", ""), ("noreply@example.com", "")],
)
def test_the_support_address_is_one_people_can_write_to(sender, shown):
    with override_settings(DEFAULT_FROM_EMAIL=sender):
        message = composed()
    assert ("Need help?" in message["body"]) == bool(shown)
    assert (f"mailto:{shown}" in message["html_body"]) if shown else ("mailto:" not in message["html_body"])


@pytest.mark.parametrize(("seconds", "words"), [(60, "1 minute"), (600, "10 minutes"), (3600, "1 hour"), (7200, "2 hours"), (5400, "90 minutes")])
def test_duration(seconds, words):
    assert design.duration(seconds) == words


@pytest.mark.django_db
def test_the_logo_travels_inside_the_message(django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        send_email_on_commit(to="sara@example.com", subject="Hello", **composed())
    sent = mail.outbox[-1]
    assert sent.alternatives[0][1] == "text/html"
    parts = list(sent.message().walk())
    logo = next(part for part in parts if part.get_content_type() == "image/png")
    assert logo["Content-ID"] == "<intellihire-logo>" and logo.get_content_disposition() == "inline"
    assert parts[0].get_content_type() == "multipart/related"
    assert {"text/plain", "text/html"} <= {part.get_content_type() for part in parts}


@pytest.mark.django_db
def test_an_email_without_the_design_gets_no_logo(django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        send_email_on_commit(to="sara@example.com", subject="Hello", body="Plain", html_body="<b>x</b>")
    assert mail.outbox[-1].attachments == []
