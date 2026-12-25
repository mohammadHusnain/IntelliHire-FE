"""The question validation engine: what the model wrote is checked in code before a candidate ever sees it.

A question is kept only if it is well formed, has four distinct options and one valid correct answer, does not lean on
the other options ("all of the above"), and is not a repeat of a question already kept. Options are then put in a
fixed pseudo-random order so the correct answer is not always where the model likes to put it.
"""
import hashlib
import random
import re

from ..models import OPTIONS_PER_QUESTION, QUESTION_DIFFICULTIES

TOPIC_MAX = 60
SIMILARITY = 0.8  # two questions sharing this share of their words are treated as the same question

_WORDS = re.compile(r"[a-z0-9]+")
# An option that points at the other options ("all of the above", "both A and B", "options A and C") cannot survive
# shuffling, so such a question is dropped. A bare "a or b" is left alone: it is a valid code option.
_RELATIVE_OPTION = re.compile(
    r"\b(all|none|both|neither|any)\s+of\s+(the\s+)?(above|these|those|the\s+following|the\s+options)\b"
    r"|\b(all|none)\s+the\s+above\b|\bboth\s+(options?\s+)?[a-d]\s+(and|&)\s+[a-d]\b|\b(options?|answers?|choices?)\s+[a-d]\b(?!\s*[=(\[.])",
    re.IGNORECASE,
)
_STOP = frozenset("a an the of in on to is are was were be been it its for and or with as by at from that this which what how why when do does did can".split())


def _text(value):
    return " ".join(str(value or "").split())


def tokens(text):
    """The meaningful lower-case words of a text, for comparing two questions."""
    return frozenset(w for w in _WORDS.findall(text.lower()) if w not in _STOP)


def similar(a, b):
    """True when two token sets are (nearly) the same question."""
    if not a or not b:
        return False
    return len(a & b) / len(a | b) >= SIMILARITY


def clean_topic(value, allowed=()):
    """A tidy topic name; one that matches a requested skill (any capitalisation) is spelled the way it was requested."""
    topic = _text(value)[:TOPIC_MAX].strip(" .:-")
    for name in allowed:
        if name.casefold() == topic.casefold():
            return name
    return topic


def clean_question(raw, *, fallback_difficulty, skills=()):
    """The question as a plain dict ready to store, or None when it is not good enough to offer."""
    if not isinstance(raw, dict):
        return None
    text = _text(raw.get("question"))
    explanation = _text(raw.get("explanation"))
    options = raw.get("options")
    if not text or not explanation or not isinstance(options, list) or len(options) != OPTIONS_PER_QUESTION:
        return None
    options = [_text(o) for o in options]
    if any(not o for o in options) or len({o.casefold() for o in options}) != OPTIONS_PER_QUESTION:
        return None
    if any(_RELATIVE_OPTION.search(o) for o in options):
        return None
    correct = raw.get("correct_index")
    if isinstance(correct, bool) or not isinstance(correct, int) or not 0 <= correct < OPTIONS_PER_QUESTION:
        return None
    topic = clean_topic(raw.get("topic"), skills)
    if not topic:
        return None
    difficulty = raw.get("difficulty")
    if difficulty not in {d.value for d in QUESTION_DIFFICULTIES}:
        difficulty = fallback_difficulty
    return {"text": text, "options": options, "correct_index": correct, "explanation": explanation, "topic": topic, "difficulty": difficulty}


def shuffle_options(question):
    """The same question with its options in a fixed pseudo-random order (seeded by the question) and the key moved with them."""
    seed = int.from_bytes(hashlib.sha256(question["text"].encode()).digest()[:8], "big")
    order = list(range(OPTIONS_PER_QUESTION))
    random.Random(seed).shuffle(order)
    return {**question, "options": [question["options"][i] for i in order], "correct_index": order.index(question["correct_index"])}


def accept(raw_questions, kept, *, fallback_difficulties, skills=()):
    """Validate a batch against the questions already kept; returns the new, good, unique questions in order.

    `fallback_difficulties` is the difficulty to assume for a question whose own value is missing, by position.
    """
    seen = [tokens(q["text"]) for q in kept]
    seen_text = {_text(q["text"]).casefold() for q in kept}
    accepted = []
    for index, raw in enumerate(raw_questions or []):
        fallback = fallback_difficulties[min(index, len(fallback_difficulties) - 1)] if fallback_difficulties else "intermediate"
        question = clean_question(raw, fallback_difficulty=fallback, skills=skills)
        if question is None:
            continue
        words = tokens(question["text"])
        if question["text"].casefold() in seen_text or any(similar(words, other) for other in seen):
            continue
        seen.append(words)
        seen_text.add(question["text"].casefold())
        accepted.append(shuffle_options(question))
    return accepted
