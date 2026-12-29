"""One design for every IntelliHire email.

Write the content once, as blocks, and `compose()` returns both versions of the message: plain text (for old mail apps,
screen readers and spam filters) and HTML (`templates/email/message.html`). The template escapes everything it prints,
so names, reasons and posts typed by people are safe to pass in.

    send_email_on_commit(to=..., subject=..., kind=..., **compose(picture="verify", heading=..., blocks=[text(...), code(...)], ...))

`picture` is one of the pictures `scripts/email_art.py` draws, one for each kind of email. With `EMAIL_PICTURES_URL` set,
the email shows the moving one from the public website; otherwise the still one in `templates/email/art/` travels inside it.
Moving pictures are never put inside: they are too heavy, and Gmail lists a heavy picture as an attachment under the subject.
"""
import re
from email.mime.image import MIMEImage
from email.utils import parseaddr
from functools import lru_cache
from pathlib import Path

from django.conf import settings
from django.template.loader import render_to_string
from django.utils import timezone
from PIL import Image

FOLDER = Path(__file__).parent / "templates" / "email"
LOGO = "logo"
STATES = {"done": "Done", "current": "Now", "waiting": "Later", "skipped": "Skipped"}
INK, WHITE = "#0D0D0D", "#FFFFFF"


def site_url(path):
    return f"{settings.FRONTEND_URL.rstrip('/')}{path}"


def when(moment):
    return moment.strftime("%d %B %Y, %H:%M UTC")


def duration(seconds):
    """900 -> "15 minutes", 3600 -> "1 hour"."""
    minutes = max(1, round(seconds / 60))
    amount, unit = (minutes // 60, "hour") if minutes % 60 == 0 else (minutes, "minute")
    return f"{amount} {unit}{'' if amount == 1 else 's'}"


def mark(name, colour=""):
    """A company or a person as one letter on a tile: in the company's own colour when it has one."""
    name, colour = str(name).strip(), colour if re.fullmatch(r"#[0-9A-Fa-f]{6}", colour or "") else INK
    red, green, blue = (int(colour[i:i + 2], 16) for i in (1, 3, 5))
    return {"letter": name[:1].upper(), "ground": colour, "ink": INK if (red * 299 + green * 587 + blue * 114) / 1000 > 150 else WHITE}


def _rows(pairs):
    """Label and value pairs. One with an empty value is left out."""
    return [{"label": label, "value": value} for label, value in pairs if value]


def _lines(*parts):
    return "\n".join(str(part) for part in parts if part)


def _plain(rows):
    return _lines(*(f"{row['label']}: {row['value']}" for row in rows))


# --- Blocks: each one knows its HTML data and its plain text --------------------------------------------------------
def text(*paragraphs):
    paragraphs = [p for p in paragraphs if p]
    return {"kind": "text", "paragraphs": paragraphs, "plain": "\n\n".join(paragraphs)}


def button(label, url):
    return {"kind": "button", "label": label, "url": url, "plain": f"{label}:\n{url}"}


def code(value, hint=""):
    """A code to type in, and how long it works."""
    return {"kind": "code", "value": value, "hint": hint, "plain": _lines(f"    {value}", hint)}


def tiles(*pairs):
    """Two or three short facts side by side."""
    rows = _rows(pairs)
    return {"kind": "tiles", "rows": rows, "share": 100 // max(1, len(rows)), "plain": _plain(rows)}


def ticket(title, subtitle, *pairs):
    """The one thing the email is about, on a dark ticket. The pairs are printed under the fold."""
    rows = _rows(pairs)
    return {"kind": "ticket", "title": title, "subtitle": subtitle, "rows": rows, "plain": _lines(title, subtitle, _plain(rows))}


def card(name, about="", *pairs, colour="", letter="", chip="", headline="", body=""):
    """A company, a person or a community: a letter tile and a name, then what is known about it or what it wrote.

    The tile shows the first letter of `name`, or of `letter` when the card is about something of a company's."""
    rows = _rows(pairs)
    return {
        "kind": "card", "name": name, "about": about, "mark": mark(letter or name, colour), "chip": chip, "rows": rows, "headline": headline, "body": body,
        "plain": _lines(name, about, chip, _plain(rows)) + "".join(f"\n\n{part}" for part in (headline, body) if part),
    }  # fmt: skip


def deadline(label, moment, detail="", time=True):
    """A date to keep, as a leaf from a calendar."""
    day = f"{moment:%A}, {moment.day} {moment:%B %Y}"
    return {
        "kind": "deadline", "label": label, "month": f"{moment:%b}", "day": moment.day, "date": day,
        "detail": _lines(f"{moment:%H:%M} UTC" if time else "", detail).replace("\n", ". "),
        "plain": _lines(f"{label}: {when(moment) if time else f'{moment:%d %B %Y} (UTC)'}", detail),
    }  # fmt: skip


def stages(*pairs):
    """Where something stands: (label, state) pairs, each state one of `STATES`."""
    rows = [{"label": label, "state": state, "word": STATES[state]} for label, state in pairs]
    return {"kind": "stages", "rows": rows, "share": 100 // len(rows), "plain": _lines(*(f"{row['label']}: {row['word'].lower()}" for row in rows))}


def steps(title, *items):
    return {"kind": "steps", "title": title, "items": items, "plain": "\n".join([title, *(f"{n}. {item}" for n, item in enumerate(items, 1))])}


def quote(title, value):
    """Words somebody else wrote, such as a reason. Nothing when there are none."""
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


def compose(*, heading, blocks, preview, reason, picture="", name="", company=None):
    """Both versions of one email, ready for `send_email_on_commit(**...)`.

    `preview` is the grey line an inbox shows after the subject; `reason` tells people why they got this email;
    `company` is the company IntelliHire writes for: its name and colour are shown, and its own team answers the questions.
    """
    blocks = [block for block in blocks if block]
    for before, block in zip(blocks, blocks[1:]):
        if block["kind"] == "text" and before["kind"] != "text":
            block["gap"] = 10  # a paragraph needs more air under a table or a box than under another paragraph
        if block["kind"] == before["kind"] == "note":
            block["close"] = True
    greeting = f"Hello {name}," if name else "Hello,"
    support = _support_address()
    sender = f"Sent by IntelliHire for {company.name}." if company else "Sent by IntelliHire."
    help_line = ("Problem with this email or a link?" if company else "Need help?") if support else ""
    footer = "\n".join(line for line in (reason, sender, f"{help_line} Write to {support}" if support else "") if line)
    body = "\n\n".join([greeting, *(block["plain"] for block in blocks), "--\n" + footer]) + "\n"
    html = render_to_string(
        "email/message.html",
        {
            "heading": heading, "greeting": greeting, "blocks": blocks, "preview": preview, "reason": reason, "sender": sender,
            "help_line": help_line, "support": support, "year": timezone.now().year, "logo": _cid(LOGO), "picture": picture and _picture(picture),
            "company": company and {"name": company.name, "mark": mark(company.name, company.primary_color)},
            "button": next((block for block in blocks if block["kind"] == "button"), None),
        },
    )  # fmt: skip
    return {"body": body, "html_body": html}


def _cid(name):
    return f"cid:intellihire-{name}"


def _picture(name):
    """Where the picture of an email comes from. A misspelt name fails here, not when the email is sent."""
    ground, site = _ground(name), settings.EMAIL_PICTURES_URL
    return {"ground": ground, "src": f"{site}/{name}.gif" if site else _cid(name), "still": f"{site}/{name}.png" if site else ""}


@lru_cache(maxsize=64)
def _ground(name):
    """The colour behind a picture: it fills the space until the picture is there, or where a mail app blocks pictures."""
    with Image.open(FOLDER / "art" / f"{name}.png") as image:
        return "#{:02X}{:02X}{:02X}".format(*image.convert("RGB").getpixel((0, 0)))


@lru_cache(maxsize=64)
def _picture_bytes(name):
    return (FOLDER / (f"{LOGO}.png" if name == LOGO else f"art/{name}.png")).read_bytes()


def attach_pictures(message, html):
    """Put the pictures an email refers to by `cid:` inside the message: they show without the "display images" button."""
    for name in dict.fromkeys(re.findall(r'src="cid:intellihire-([a-z-]+)"', html)):
        image = MIMEImage(_picture_bytes(name), "png")
        image.add_header("Content-ID", f"<intellihire-{name}>")
        image.add_header("Content-Disposition", "inline", filename=f"{'intellihire' if name == LOGO else name}.png")
        message.mixed_subtype = "related"
        message.attach(image)
