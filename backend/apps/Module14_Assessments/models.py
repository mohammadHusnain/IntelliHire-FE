import uuid

from django.conf import settings
from django.db import models

from apps.common.constraints import enum_check


class Difficulty(models.TextChoices):
    BEGINNER = "beginner", "Beginner"
    INTERMEDIATE = "intermediate", "Intermediate"
    ADVANCED = "advanced", "Advanced"
    MIXED = "mixed", "Mixed difficulty"


# What a single question can be: "mixed" is only a choice for the whole assessment.
QUESTION_DIFFICULTIES = (Difficulty.BEGINNER, Difficulty.INTERMEDIATE, Difficulty.ADVANCED)


class GenerationStatus(models.TextChoices):
    GENERATING = "generating", "Generating"
    READY = "ready", "Ready"
    FAILED = "failed", "Failed"


class AttemptStatus(models.TextChoices):
    IN_PROGRESS = "in_progress", "In progress"
    SUBMITTED = "submitted", "Submitted"


class InsightsStatus(models.TextChoices):
    NONE = "none", "Not started"
    GENERATING = "generating", "Generating"
    READY = "ready", "Ready"
    FAILED = "failed", "Failed"


OPTIONS_PER_QUESTION = 4


class Assessment(models.Model):
    """A test a candidate built for themselves: what to cover (the form) and the questions the model wrote for it."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="assessments")
    title = models.CharField(max_length=150)
    job_role = models.CharField(max_length=120)
    job_description = models.TextField(blank=True, default="")
    skills = models.JSONField(default=list, blank=True)
    difficulty = models.CharField(max_length=15, choices=Difficulty.choices)
    # What the candidate asked for. The questions actually written may be fewer (see ASSESSMENT_MIN_FILL_PERCENT).
    question_count = models.PositiveSmallIntegerField()
    duration_minutes = models.PositiveSmallIntegerField()
    instructions = models.TextField(blank=True, default="")
    generation_status = models.CharField(max_length=12, choices=GenerationStatus.choices, default=GenerationStatus.GENERATING)
    # A machine code for the candidate's screen ("ai_unavailable", "too_few_questions", ...); empty unless failed.
    generation_error = models.CharField(max_length=40, blank=True, default="")
    generation_started_at = models.DateTimeField(auto_now_add=True)
    generated_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    # A deleted assessment keeps only this empty shell (no text, questions or attempts) so deleting cannot reset the
    # daily allowance. It is invisible everywhere else.
    deleted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["owner", "-created_at"], name="assessment_owner_created_idx")]
        constraints = [
            enum_check("difficulty", Difficulty, "assessment_difficulty_valid"),
            enum_check("generation_status", GenerationStatus, "assessment_generation_valid"),
            models.CheckConstraint(condition=models.Q(question_count__gte=1, question_count__lte=100), name="assessment_count_range"),
            models.CheckConstraint(condition=models.Q(duration_minutes__gte=1, duration_minutes__lte=600), name="assessment_minutes_range"),
            # One test being written at a time per candidate: the model calls are the expensive part.
            models.UniqueConstraint(
                fields=["owner"], condition=models.Q(generation_status="generating", deleted_at__isnull=True), name="assessment_one_generating_per_owner"
            ),
        ]

    def __str__(self):
        return self.title


class AssessmentQuestion(models.Model):
    """One multiple-choice question. `correct_index` and `explanation` are never sent while an attempt is open."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    assessment = models.ForeignKey(Assessment, on_delete=models.CASCADE, related_name="questions")
    position = models.PositiveSmallIntegerField()
    text = models.TextField()
    options = models.JSONField()
    correct_index = models.PositiveSmallIntegerField()
    explanation = models.TextField()
    topic = models.CharField(max_length=60)
    difficulty = models.CharField(max_length=15)

    class Meta:
        ordering = ["position"]
        constraints = [
            models.UniqueConstraint(fields=["assessment", "position"], name="assessmentquestion_position_unique"),
            models.CheckConstraint(condition=models.Q(correct_index__lt=OPTIONS_PER_QUESTION), name="assessmentquestion_correct_in_range"),
            models.CheckConstraint(
                condition=models.Q(difficulty__in=[d.value for d in QUESTION_DIFFICULTIES]), name="assessmentquestion_difficulty_valid"
            ),
        ]


class AssessmentAttempt(models.Model):
    """One sitting of an assessment. The deadline is fixed when it starts, so the server, not the browser, owns the clock."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    assessment = models.ForeignKey(Assessment, on_delete=models.CASCADE, related_name="attempts")
    number = models.PositiveSmallIntegerField()
    status = models.CharField(max_length=12, choices=AttemptStatus.choices, default=AttemptStatus.IN_PROGRESS)
    started_at = models.DateTimeField()
    deadline = models.DateTimeField()
    submitted_at = models.DateTimeField(null=True, blank=True)
    # True when the time ran out (or the candidate left and the sweep closed it) rather than the candidate pressing submit.
    auto_submitted = models.BooleanField(default=False)
    # The result, computed in code at submission and frozen.
    total_questions = models.PositiveSmallIntegerField(default=0)
    correct_count = models.PositiveSmallIntegerField(default=0)
    incorrect_count = models.PositiveSmallIntegerField(default=0)
    unanswered_count = models.PositiveSmallIntegerField(default=0)
    percentage = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    time_taken_seconds = models.PositiveIntegerField(null=True, blank=True)
    # [{skill, total, correct, percentage}] in the order the skills first appear in the test.
    skill_breakdown = models.JSONField(default=list, blank=True)
    # The model's words about the result (strengths, weaknesses, advice). The numbers above never depend on it.
    insights = models.JSONField(default=dict, blank=True)
    insights_status = models.CharField(max_length=12, choices=InsightsStatus.choices, default=InsightsStatus.NONE)
    insights_started_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-started_at", "-id"]
        indexes = [models.Index(fields=["status", "deadline"], name="attempt_status_deadline_idx")]
        constraints = [
            enum_check("status", AttemptStatus, "attempt_status_valid"),
            enum_check("insights_status", InsightsStatus, "attempt_insights_valid"),
            models.UniqueConstraint(fields=["assessment", "number"], name="attempt_number_unique"),
            models.UniqueConstraint(fields=["assessment"], condition=models.Q(status="in_progress"), name="attempt_one_open_per_assessment"),
        ]


class AttemptAnswer(models.Model):
    """The option picked for one question; saved as the candidate goes, so a closed tab loses nothing."""

    attempt = models.ForeignKey(AssessmentAttempt, on_delete=models.CASCADE, related_name="answers")
    question = models.ForeignKey(AssessmentQuestion, on_delete=models.CASCADE, related_name="+")
    selected_index = models.PositiveSmallIntegerField(null=True, blank=True)
    answered_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["attempt", "question"], name="attemptanswer_unique"),
            models.CheckConstraint(
                condition=models.Q(selected_index__isnull=True) | models.Q(selected_index__lt=OPTIONS_PER_QUESTION),
                name="attemptanswer_index_in_range",
            ),
        ]
