import uuid

from django.conf import settings
from django.db import models

from apps.common.constraints import enum_check

from .languages import LANGUAGE_CHOICES


class Difficulty(models.TextChoices):
    BEGINNER = "beginner", "Beginner"
    INTERMEDIATE = "intermediate", "Intermediate"
    ADVANCED = "advanced", "Advanced"


class Kind(models.TextChoices):
    ALGORITHM = "algorithm", "Algorithm"
    DATA_STRUCTURES = "data_structures", "Data structures"
    LOGIC = "logic", "Logical problem"
    DATABASE = "database", "Database query"
    DEBUGGING = "debugging", "Debugging"
    PRACTICAL = "practical", "Practical scenario"
    MIXED = "mixed", "Any kind"


class GenerationStatus(models.TextChoices):
    GENERATING = "generating", "Generating"
    READY = "ready", "Ready"
    FAILED = "failed", "Failed"


class AttemptStatus(models.TextChoices):
    IN_PROGRESS = "in_progress", "In progress"
    SUBMITTED = "submitted", "Submitted"


class GradingStatus(models.TextChoices):
    NONE = "none", "Not started"
    GRADING = "grading", "Running the tests"
    GRADED = "graded", "Graded"
    FAILED = "failed", "Failed"


class InsightsStatus(models.TextChoices):
    NONE = "none", "Not started"
    GENERATING = "generating", "Generating"
    READY = "ready", "Ready"
    FAILED = "failed", "Failed"


class CaseStatus(models.TextChoices):
    PASSED = "passed", "Passed"
    FAILED = "failed", "Wrong output"
    ERROR = "error", "Runtime error"
    TIMEOUT = "timeout", "Time limit exceeded"
    MEMORY = "memory", "Memory limit exceeded"
    COMPILE_ERROR = "compile_error", "Did not compile"


class RunKind(models.TextChoices):
    TESTS = "tests", "Visible tests"
    CUSTOM = "custom", "Custom input"


class CodingChallenge(models.Model):
    """A problem the model wrote for one candidate, in one language, with the tests that grade it.

    The reference solution and the hidden tests are server-only: a sitting and a report never carry them.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="coding_challenges")
    language = models.CharField(max_length=12, choices=LANGUAGE_CHOICES)
    difficulty = models.CharField(max_length=15, choices=Difficulty.choices)
    kind = models.CharField(max_length=16, choices=Kind.choices, default=Kind.MIXED)
    topic = models.CharField(max_length=120, blank=True, default="")
    notes = models.TextField(blank=True, default="")
    duration_minutes = models.PositiveSmallIntegerField()
    # The problem (empty until the model has written it).
    title = models.CharField(max_length=150, blank=True, default="")
    statement = models.TextField(blank=True, default="")
    input_format = models.TextField(blank=True, default="")
    output_format = models.TextField(blank=True, default="")
    constraints = models.JSONField(default=list, blank=True)
    starter_code = models.TextField(blank=True, default="")
    # SQL only: the CREATE TABLE script every test starts from, and whether the row order matters.
    sql_schema = models.TextField(blank=True, default="")
    order_matters = models.BooleanField(default=True)
    reference_solution = models.TextField(blank=True, default="")
    generation_status = models.CharField(max_length=12, choices=GenerationStatus.choices, default=GenerationStatus.GENERATING)
    generation_error = models.CharField(max_length=40, blank=True, default="")
    generation_started_at = models.DateTimeField(auto_now_add=True)
    generated_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    # Deleting leaves only this empty shell so it cannot reset the daily allowance.
    deleted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["owner", "-created_at"], name="coding_owner_created_idx")]
        constraints = [
            enum_check("difficulty", Difficulty, "coding_difficulty_valid"),
            enum_check("kind", Kind, "coding_kind_valid"),
            enum_check("generation_status", GenerationStatus, "coding_generation_valid"),
            models.CheckConstraint(condition=models.Q(duration_minutes__gte=1, duration_minutes__lte=240), name="coding_minutes_range"),
            models.UniqueConstraint(
                fields=["owner"], condition=models.Q(generation_status="generating", deleted_at__isnull=True), name="coding_one_generating_per_owner"
            ),
        ]

    def __str__(self):
        return self.title or f"{self.language} challenge"


class CodingTestCase(models.Model):
    """One test. For SQL `input` is the script that fills the tables for this test and `expected_output` the rows."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    challenge = models.ForeignKey(CodingChallenge, on_delete=models.CASCADE, related_name="tests")
    position = models.PositiveSmallIntegerField()
    input = models.TextField(blank=True, default="")
    expected_output = models.TextField()
    is_visible = models.BooleanField(default=False)
    note = models.CharField(max_length=200, blank=True, default="")

    class Meta:
        ordering = ["position"]
        constraints = [models.UniqueConstraint(fields=["challenge", "position"], name="codingtest_position_unique")]


class CodingAttempt(models.Model):
    """One sitting. The deadline is fixed when it starts, so the server, not the browser, owns the clock."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    challenge = models.ForeignKey(CodingChallenge, on_delete=models.CASCADE, related_name="attempts")
    number = models.PositiveSmallIntegerField()
    status = models.CharField(max_length=12, choices=AttemptStatus.choices, default=AttemptStatus.IN_PROGRESS)
    started_at = models.DateTimeField()
    deadline = models.DateTimeField()
    submitted_at = models.DateTimeField(null=True, blank=True)
    auto_submitted = models.BooleanField(default=False)
    # The candidate's work, saved as they type; frozen at submission.
    code = models.TextField(blank=True, default="")
    code_saved_at = models.DateTimeField(null=True, blank=True)
    runs_count = models.PositiveSmallIntegerField(default=0)
    # The grading, computed in code against every test and frozen.
    grading_status = models.CharField(max_length=10, choices=GradingStatus.choices, default=GradingStatus.NONE)
    grading_error = models.CharField(max_length=40, blank=True, default="")
    grading_started_at = models.DateTimeField(null=True, blank=True)
    tests_total = models.PositiveSmallIntegerField(default=0)
    tests_passed = models.PositiveSmallIntegerField(default=0)
    percentage = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    time_taken_seconds = models.PositiveIntegerField(null=True, blank=True)
    # [{test_id, status, time_ms, memory_kb, actual, error}] in test order, plus `compile_error` when it did not compile.
    results = models.JSONField(default=list, blank=True)
    compile_error = models.TextField(blank=True, default="")
    performance = models.JSONField(default=dict, blank=True)
    # The model's words about the approach. The score never depends on it.
    insights = models.JSONField(default=dict, blank=True)
    insights_status = models.CharField(max_length=12, choices=InsightsStatus.choices, default=InsightsStatus.NONE)
    insights_started_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-started_at", "-id"]
        indexes = [models.Index(fields=["status", "deadline"], name="codingatt_status_deadline_idx")]
        constraints = [
            enum_check("status", AttemptStatus, "codingattempt_status_valid"),
            enum_check("grading_status", GradingStatus, "codingattempt_grading_valid"),
            enum_check("insights_status", InsightsStatus, "codingattempt_insights_valid"),
            models.UniqueConstraint(fields=["challenge", "number"], name="codingattempt_number_unique"),
            models.UniqueConstraint(fields=["challenge"], condition=models.Q(status="in_progress"), name="codingattempt_one_open_per_challenge"),
        ]


class CodingRun(models.Model):
    """One press of Run during a sitting: kept so the report can show how the candidate worked toward the answer."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    attempt = models.ForeignKey(CodingAttempt, on_delete=models.CASCADE, related_name="runs")
    kind = models.CharField(max_length=8, choices=RunKind.choices)
    created_at = models.DateTimeField(auto_now_add=True)
    passed = models.PositiveSmallIntegerField(default=0)
    total = models.PositiveSmallIntegerField(default=0)
    outcome = models.CharField(max_length=14)  # passed, failed, error, timeout, memory, compile_error

    class Meta:
        ordering = ["created_at"]
        constraints = [enum_check("kind", RunKind, "codingrun_kind_valid")]
