"""Writing a coding challenge: the form (create, retry, delete) and the AI generation job.

The model call and the code execution used to check its answer both happen outside any database transaction. A problem
is only stored once it passed `problem.validate`; up to CODING_MAX_ROUNDS model calls are made to get one.
"""
import logging
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.common.errors import violated_constraint
from apps.Module1_Authentication.models import User
from apps.Module5_Foundation.ai import llm
from apps.Module5_Foundation.ai.errors import AIConfigurationError, AIError, AIPolicyBlocked
from apps.Module5_Foundation.ai.prompts import wrap_untrusted
from apps.Module5_Foundation.events import log_event

from .. import languages
from ..execution.base import ExecutionUnavailable, get_executor
from ..models import CodingChallenge, CodingTestCase, GenerationStatus, Kind
from . import problem

logger = logging.getLogger(__name__)

ONE_GENERATING = "coding_one_generating_per_owner"
EARLIER_TITLES = 10
GUIDANCE = {
    "beginner": "one simple idea, a short loop or a basic data structure, nothing tricky",
    "intermediate": "a standard interview-style problem that needs a sensible approach and care with edge cases",
    "advanced": "a harder problem where the obvious approach is too slow or too naive and the efficient one needs insight",
}
KIND_TEXT = {
    Kind.ALGORITHM: "algorithm", Kind.DATA_STRUCTURES: "data_structures", Kind.LOGIC: "logic", Kind.DATABASE: "database",
    Kind.DEBUGGING: "debugging", Kind.PRACTICAL: "practical", Kind.MIXED: "any (you choose a suitable kind)",
}  # fmt: skip


class GenerationInProgress(Exception):
    def __init__(self, challenge_id):
        self.challenge_id = challenge_id


class DailyLimitReached(Exception):
    def __init__(self, resets_at):
        self.resets_at = resets_at


def _day_ago(now):
    return now - timedelta(hours=24)


@transaction.atomic
def create(user, values):
    """Store the form and mark the challenge as being written. The caller starts the task after the commit."""
    now = timezone.now()
    User.objects.select_for_update().get(pk=user.pk)
    running = CodingChallenge.objects.filter(owner=user, generation_status=GenerationStatus.GENERATING, deleted_at__isnull=True).first()
    if running:
        raise GenerationInProgress(running.pk)
    recent = CodingChallenge.objects.filter(owner=user, created_at__gte=_day_ago(now))
    if recent.count() >= settings.CODING_CHALLENGES_PER_DAY:
        raise DailyLimitReached(recent.order_by("created_at").first().created_at + timedelta(hours=24))
    try:
        with transaction.atomic():
            challenge = CodingChallenge.objects.create(
                owner=user, language=values["language"], difficulty=values["difficulty"], kind=values["kind"],
                topic=values.get("topic", ""), notes=values.get("notes", ""), duration_minutes=values["duration_minutes"],
            )  # fmt: skip
    except IntegrityError as exc:
        if violated_constraint(exc) == ONE_GENERATING:
            raise GenerationInProgress(None) from exc
        raise
    log_event(
        "coding.created", summary="Coding challenge created", actor=user, target=challenge,
        metadata={"language": challenge.language, "difficulty": challenge.difficulty},
    )  # fmt: skip
    return challenge


@transaction.atomic
def retry(challenge):
    """Write a failed challenge again from the same form. False if it is not failed."""
    challenge = CodingChallenge.objects.select_for_update().get(pk=challenge.pk)
    if challenge.generation_status != GenerationStatus.FAILED or challenge.deleted_at:
        return False
    if CodingChallenge.objects.filter(owner=challenge.owner, generation_status=GenerationStatus.GENERATING, deleted_at__isnull=True).exists():
        raise GenerationInProgress(None)
    challenge.generation_status = GenerationStatus.GENERATING
    challenge.generation_error = ""
    challenge.generation_started_at = timezone.now()
    challenge.save(update_fields=["generation_status", "generation_error", "generation_started_at"])
    return True


@transaction.atomic
def delete(challenge, user):
    """Delete means delete: the problem, the tests, the reference and every sitting go; an empty hidden shell keeps the daily count honest."""
    challenge = CodingChallenge.objects.select_for_update().get(pk=challenge.pk)
    challenge.tests.all().delete()
    challenge.attempts.all().delete()
    challenge.title = challenge.statement = challenge.input_format = challenge.output_format = ""
    challenge.starter_code = challenge.sql_schema = challenge.reference_solution = ""
    challenge.topic = challenge.notes = ""
    challenge.constraints = []
    challenge.deleted_at = timezone.now()
    if challenge.generation_status == GenerationStatus.GENERATING:
        challenge.generation_status = GenerationStatus.FAILED
        challenge.generation_error = "deleted"
    challenge.save()
    log_event("coding.deleted", summary="Coding challenge deleted", actor=user, target=challenge)


def _fail(challenge_id, code):
    CodingChallenge.objects.filter(pk=challenge_id, generation_status=GenerationStatus.GENERATING).update(
        generation_status=GenerationStatus.FAILED, generation_error=code
    )


def _variables(challenge):
    earlier = list(
        CodingChallenge.objects.filter(owner=challenge.owner, language=challenge.language, deleted_at__isnull=True)
        .exclude(pk=challenge.pk).exclude(title="").order_by("-created_at").values_list("title", flat=True)[:EARLIER_TITLES]
    )  # fmt: skip
    return {
        "language": languages.get(challenge.language).label, "difficulty": challenge.difficulty, "kind": KIND_TEXT[Kind(challenge.kind)],
        "minutes": challenge.duration_minutes, "guidance": GUIDANCE[challenge.difficulty],
        "topic": wrap_untrusted("topic", challenge.topic or "(none given)"), "notes": wrap_untrusted("notes", challenge.notes or "(none)"),
        "earlier": "\n".join(f"- {t}" for t in earlier) or "(none)",
    }  # fmt: skip


def build_problem(challenge):
    """Ask the model until a problem passes validation. Returns (problem, error_code); the problem is None on failure."""
    error = "invalid_problem"
    for _ in range(settings.CODING_MAX_ROUNDS):
        try:
            data = llm.generate_json("coding_challenge", _variables(challenge), related=challenge, feature="coding_challenge")
        except AIPolicyBlocked:
            return None, "content_blocked"
        except AIConfigurationError:
            return None, "ai_not_configured"
        except AIError:
            error = "ai_unavailable"
            continue
        try:
            return problem.validate(data, challenge), ""
        except problem.Rejected as exc:
            logger.info("Coding challenge %s rejected: %s", challenge.pk, exc.reason)
            error = "invalid_problem"
    return None, error


def generate(challenge_id):
    """The background job: write one challenge and make it ready (or failed with a reason). Safe to run twice."""
    challenge = CodingChallenge.objects.filter(pk=challenge_id, deleted_at__isnull=True).first()
    if challenge is None or challenge.generation_status != GenerationStatus.GENERATING:
        return "skipped"
    try:
        get_executor()  # no point asking the model for a problem we cannot grade
    except ExecutionUnavailable as exc:
        _fail(challenge_id, exc.code)
        return "failed"
    try:
        built, error = build_problem(challenge)
    except ExecutionUnavailable as exc:
        _fail(challenge_id, exc.code)
        return "failed"
    except Exception:
        logger.exception("Coding challenge generation crashed")
        _fail(challenge_id, "generation_error")
        return "failed"
    if built is None:
        _fail(challenge_id, error)
        return "failed"
    with transaction.atomic():
        locked = CodingChallenge.objects.select_for_update().get(pk=challenge_id)
        if locked.generation_status != GenerationStatus.GENERATING or locked.deleted_at:
            return "skipped"
        for field in ("title", "statement", "input_format", "output_format", "constraints", "starter_code", "sql_schema", "order_matters", "reference_solution"):
            setattr(locked, field, built[field])
        locked.generation_status = GenerationStatus.READY
        locked.generation_error = ""
        locked.generated_at = timezone.now()
        locked.save()
        CodingTestCase.objects.bulk_create(CodingTestCase(challenge=locked, position=i, **t) for i, t in enumerate(built["tests"], start=1))
    return "ready"


def fail_stale(now=None):
    """Mark challenges whose writing never finished as failed so the candidate can retry; returns how many."""
    now = now or timezone.now()
    cutoff = now - timedelta(minutes=settings.CODING_STALE_MINUTES)
    return CodingChallenge.objects.filter(generation_status=GenerationStatus.GENERATING, generation_started_at__lt=cutoff).update(
        generation_status=GenerationStatus.FAILED, generation_error="generation_timeout"
    )
