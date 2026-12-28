"""One design for every IntelliHire email.

Write the content once, as blocks, and `compose()` returns both versions of the message: plain text (for old mail apps,
screen readers and spam filters) and HTML (`templates/email/message.html`). The template escapes everything it prints,
so names, reasons and posts typed by people are safe to pass in.

    send_email_on_commit(to=..., subject=..., kind=..., **compose(heading=..., blocks=[text(...), button(...)], ...))
"""
from email.mime.image import MIMEImage
from email.utils import parseaddr
from functools import lru_cache
from pathlib import Path

from django.conf import settings
from django.template.loader import render_to_string
from django.utils import timezone

LOGO_CID = "intellihire-logo"
LOGO_FILE = Path(__file__).parent / "templates" / "email" / "logo.png"


def site_url(path):
    return f"{settings.FRONTEND_URL.rstrip('/')}{path}"


def when(moment):
    return moment.strftime("%d %B %Y, %H:%M UTC")


def duration(seconds):
    """900 -> "15 minutes", 3600 -> "1 hour"."""
    minutes = max(1, round(seconds / 60))
    amount, unit = (minutes // 60, "hour") if minutes % 60 == 0 else (minutes, "minute")
    return f"{amount} {unit}{'' if amount == 1 else 's'}"


# --- Blocks: each one knows its HTML data and its plain text --------------------------------------------------------
def text(*paragraphs):
    paragraphs = [p for p in paragraphs if p]
    return {"kind": "text", "paragraphs": paragraphs, "plain": "\n\n".join(paragraphs)}


def button(label, url):
    return {"kind": "button", "label": label, "url": url, "plain": f"{label}:\n{url}"}


def code(value):
    return {"kind": "code", "value": value, "plain": f"    {value}"}


def facts(*pairs):
    """Label and value rows. A row with an empty value is left out."""
    rows = [{"label": label, "value": value} for label, value in pairs if value]
    return {"kind": "facts", "rows": rows, "plain": "\n".join(f"{row['label']}: {row['value']}" for row in rows)}


def steps(title, *items):
    return {"kind": "steps", "title": title, "items": items, "plain": "\n".join([title, *(f"{n}. {item}" for n, item in enumerate(items, 1))])}


def quote(title, value):
    """Words somebody else wrote: a reason, a message, a post. Nothing when there are none."""
    return value and {"kind": "quote", "title": title, "value": value, "plain": f"{title}:\n{value}"}


def links(label, rows):
    """Several things that each have their own link. `rows`: (title, detail, url)."""
    rows = [{"title": title, "detail": detail, "url": url} for title, detail, url in rows]
    return {"kind": "links", "label": label, "rows": rows, "plain": "\n".join(f"- {r['title']} ({r['detail']}): {r['url']}" for r in rows)}


def note(title, body):
    return {"kind": "note", "title": title, "body": body, "plain": f"{title}\n{body}"}


# --- The message ----------------------------------------------------------------------------------------------------
def _support_address():
    """The address people can really write to: the sender, unless it is a no-reply one."""
    address = parseaddr(settings.DEFAULT_FROM_EMAIL)[1]
    return "" if address.lower().replace("-", "").startswith("noreply") else address


def compose(*, heading, blocks, preview, reason, name="", company=""):
    """Both versions of one email, ready for `send_email_on_commit(**...)`.

    `preview` is the grey line an inbox shows after the subject; `reason` tells people why they got this email;
    `company` is set when IntelliHire writes for a company, whose own team answers the questions.
    """
    blocks = [block for block in blocks if block]
    for before, block in zip(blocks, blocks[1:]):
        if block["kind"] == "text" and before["kind"] != "text":
            block["gap"] = 10  # a paragraph needs more air under a table or a box than under another paragraph
    greeting = f"Hello {name}," if name else "Hello,"
    support = _support_address()
    sender = f"Sent by IntelliHire for {company}." if company else "Sent by IntelliHire."
    help_line = ("Problem with this email or a link?" if company else "Need help?") if support else ""
    footer = "\n".join(line for line in (reason, sender, f"{help_line} Write to {support}" if support else "") if line)
    body = "\n\n".join([greeting, *(block["plain"] for block in blocks), "--\n" + footer]) + "\n"
    html = render_to_string(
        "email/message.html",
        {
            "heading": heading, "greeting": greeting, "blocks": blocks, "preview": preview, "reason": reason, "sender": sender,
            "help_line": help_line, "support": support, "year": timezone.now().year, "logo": f"cid:{LOGO_CID}",
        },
    )  # fmt: skip
    return {"body": body, "html_body": html}


@lru_cache(maxsize=1)
def _logo_bytes():
    return LOGO_FILE.read_bytes()


def attach_logo(message, html):
    """Put the logo inside the message, so it shows without a public address or the "display images" button."""
    if f"cid:{LOGO_CID}" not in html:
        return
    image = MIMEImage(_logo_bytes(), "png")
    image.add_header("Content-ID", f"<{LOGO_CID}>")
    image.add_header("Content-Disposition", "inline", filename="intellihire.png")
    message.mixed_subtype = "related"
    message.attach(image)
