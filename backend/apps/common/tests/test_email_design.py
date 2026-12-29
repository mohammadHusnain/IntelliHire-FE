from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from django.core import mail
from PIL import Image, ImageChops
from django.test import override_settings

from apps.common import email_design as design
from apps.common.mail import send_email_on_commit

BLOCKS = [
    design.text("First paragraph.", "", "Second paragraph."),
    design.button("Open it", "https://app.example/x?a=1&b=2"),
    design.code("482913", "Works once"),
    design.tiles(("Role", "Developer"), ("Website", "")),
    design.ticket("Growth plan", "The payment failed", ("Invoice", "INV-1"), ("Phone", "")),
    design.card("Acme", "Technology", ("Company email", "hr@acme.example"), chip="Approved", headline="A headline", body="A longer body"),
    design.deadline("Accept before", datetime(2027, 1, 5, 18, 30, tzinfo=timezone.utc)),
    design.stages(("CV review", "done"), ("Screening interview", "current"), ("Decision", "waiting")),
    design.steps("Next", "One", "Two"),
    design.quote("Reason", "Line one\nLine two"),
    design.quote("Message", ""),
    design.links("Follow", [("Developer at Acme", "Reference APP-1", "https://app.example/track/one")]),
    design.note("Keep it private", "Do not share it."),
]


MOVING = design.FOLDER.parents[4] / "frontend" / "public" / "email"
ART = sorted(path.stem for path in (design.FOLDER / "art").glob("*.png"))


def company(name="Acme", primary_color=""):
    return SimpleNamespace(name=name, primary_color=primary_color)


def composed(**changes):
    return design.compose(**{"heading": "A heading", "name": "Sara", "preview": "The preview", "blocks": BLOCKS, "reason": "Why you got it.", **changes})


def test_both_versions_carry_the_same_content():
    message = composed()
    for piece in ("Hello Sara,", "First paragraph.", "Second paragraph.", "Open it", "482913", "Works once", "Developer", "Growth plan", "INV-1", "Technology", "hr@acme.example",
                  "Approved", "A headline", "A longer body", "Accept before", "CV review", "One", "Two", "Line two", "Reference APP-1",
                  "https://app.example/track/one", "Do not share it.", "Why you got it."):  # fmt: skip
        assert piece in message["body"] and piece in message["html_body"], piece
    assert "https://app.example/x?a=1&b=2" in message["body"]
    assert 'href="https://app.example/x?a=1&amp;b=2"' in message["html_body"]
    # Rows and boxes with nothing in them are left out of both.
    for left_out in ("Website", "Phone", "Message"):
        assert left_out not in message["body"] + message["html_body"]


def test_dates_and_stages_read_well_without_the_design():
    body = composed()["body"]
    assert "Accept before: 05 January 2027, 18:30 UTC" in body
    assert "CV review: done\nScreening interview: now\nDecision: later" in body
    day = design.deadline("Accept before", datetime(2027, 1, 5, tzinfo=timezone.utc), "The link can be used once", time=False)
    assert day["plain"] == "Accept before: 05 January 2027 (UTC)\nThe link can be used once"
    assert (day["month"], day["day"], day["date"], day["detail"]) == ("Jan", 5, "Tuesday, 5 January 2027", "The link can be used once")


@pytest.mark.parametrize(
    ("colour", "ground", "ink"),
    [("#0E7C66", "#0E7C66", "#FFFFFF"), ("#FFE14D", "#FFE14D", "#0D0D0D"), ("", "#0D0D0D", "#FFFFFF"), ("red;}", "#0D0D0D", "#FFFFFF")],
)
def test_a_company_is_shown_by_its_name_and_colour(colour, ground, ink):
    html = composed(company=company("Kite & Co", colour))["html_body"]
    assert "Kite &amp; Co" in html and f'background:{ground};border-radius:8px;font-size:14px;line-height:30px;font-weight:600;color:{ink};">K<' in html
    assert "red;}" not in html
    assert "Sent by IntelliHire for Kite &amp; Co." in html


def test_words_typed_by_people_cannot_add_html():
    attack = '<script>alert(1)</script><a href="https://bad.example">x</a>'
    html = composed(
        heading=attack, name=attack, preview=attack, reason=attack, company=company(attack, attack),
        blocks=[design.text(attack), design.tiles((attack, attack)), design.ticket(attack, attack, (attack, attack)), design.code(attack, attack),
                design.card(attack, attack, (attack, attack), colour=attack, letter=attack, chip=attack, headline=attack, body=attack), design.quote(attack, attack), design.steps(attack, attack), design.note(attack, attack),
                design.links(attack, [(attack, attack, "https://app.example/")]), design.button(attack, "https://app.example/")],
    )["html_body"]  # fmt: skip
    assert "<script" not in html and 'href="https://bad.example"' not in html


def test_nothing_in_the_message_is_downloaded():
    html = composed(picture="verify")["html_body"]
    assert 'src="cid:intellihire-logo"' in html and 'src="cid:intellihire-verify"' in html
    assert html.count("src=") == 2 and "url(" not in html and "<link" not in html


@pytest.mark.parametrize("name", ART)
def test_every_picture_is_light_and_has_the_right_size(name):
    data = (design.FOLDER / "art" / f"{name}.png").read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n" 
    assert len(data) < 20_000  # Gmail lists a heavier picture as an attachment under the subject
    assert (int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")) == (1160, 464)


@pytest.mark.skipif(not MOVING.is_dir(), reason="the website is not in this checkout")
@pytest.mark.parametrize("name", ART)
def test_every_picture_has_a_moving_one_on_the_website(name):
    """It plays three times, and starts and ends finished: old Outlook only shows the first frame."""
    path = MOVING / f"{name}.gif"
    assert path.stat().st_size < 600_000 and (MOVING / f"{name}.png").read_bytes() == (design.FOLDER / "art" / f"{name}.png").read_bytes()
    with Image.open(path) as moving:
        assert moving.size == (1160, 464) and moving.n_frames > 5 and moving.info["loop"] == 2
        first = moving.convert("RGB")
        time = 0
        for frame in range(moving.n_frames):
            moving.seek(frame)
            time += moving.info["duration"]
        assert 3000 <= time <= 4500
        assert ImageChops.difference(first, moving.convert("RGB")).getbbox() is None


@pytest.mark.django_db
def test_the_moving_picture_comes_from_the_website_and_is_not_attached(settings, django_capture_on_commit_callbacks):
    settings.EMAIL_PICTURES_URL = "https://site.example/email"
    message = composed(picture="verify")
    assert 'src="https://site.example/email/verify.gif"' in message["html_body"]
    assert '(prefers-reduced-motion: reduce)" srcset="https://site.example/email/verify.png"' in message["html_body"]
    assert 'bgcolor="#0D0D0D" style="background:#0D0D0D;' in message["html_body"]  # its own ground, while it loads
    assert "site.example" not in message["body"]
    with django_capture_on_commit_callbacks(execute=True):
        send_email_on_commit(to="user@example.com", subject="Hello", **message)
    images = [part for part in mail.outbox[0].message().walk() if part.get_content_maintype() == "image"]
    assert [image["Content-ID"] for image in images] == ["<intellihire-logo>"]


def test_every_email_names_a_picture_that_exists_and_none_is_left_over():
    apps = design.FOLDER.parents[2]
    files = [*apps.glob("*/emails.py"), *apps.glob("*/services/emails.py"), *apps.glob("*/services/notices.py"), apps / "Module5_Foundation" / "alerts.py"]
    code = "\n".join(path.read_text(encoding="utf-8") for path in files)
    # `interview-screening` and `interview-technical` are put together from the kind of interview.
    assert [name for name in ART if f'"{name}"' not in code and name not in ("interview-screening", "interview-technical")] == []
    with pytest.raises(FileNotFoundError):
        composed(picture="no-such-picture")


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
def test_the_pictures_travel_inside_the_message(django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        send_email_on_commit(to="sara@example.com", subject="Hello", **composed(picture="verify"))
    sent = mail.outbox[-1]
    assert sent.alternatives[0][1] == "text/html"
    parts = list(sent.message().walk())
    images = [part for part in parts if part.get_content_type() == "image/png"]
    assert [image["Content-ID"] for image in images] == ["<intellihire-logo>", "<intellihire-verify>"]
    assert [image.get_filename() for image in images] == ["intellihire.png", "verify.png"]
    assert all(image.get_content_disposition() == "inline" for image in images)
    assert parts[0].get_content_type() == "multipart/related"
    assert {"text/plain", "text/html"} <= {part.get_content_type() for part in parts}


@pytest.mark.django_db
def test_an_email_without_the_design_gets_no_pictures(django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        send_email_on_commit(to="sara@example.com", subject="Hello", body="Plain", html_body="<b>x</b>")
    assert mail.outbox[-1].attachments == []
