from django.contrib import admin

from .models import CodingAttempt, CodingChallenge


class _ReadOnly(admin.ModelAdmin):
    """Candidates' practice material is private: staff may look, not edit."""

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


@admin.register(CodingChallenge)
class CodingChallengeAdmin(_ReadOnly):
    list_display = ("id", "owner", "language", "difficulty", "kind", "generation_status", "created_at", "deleted_at")
    list_filter = ("generation_status", "language", "difficulty")
    # The problem, the tests, the reference solution and what the candidate typed are deliberately not shown.
    fields = ("owner", "language", "difficulty", "kind", "duration_minutes", "generation_status", "generation_error", "created_at", "deleted_at")


@admin.register(CodingAttempt)
class CodingAttemptAdmin(_ReadOnly):
    list_display = ("id", "challenge", "number", "status", "grading_status", "percentage", "auto_submitted", "started_at")
    list_filter = ("status", "grading_status", "insights_status", "auto_submitted")
    fields = (
        "challenge", "number", "status", "started_at", "deadline", "submitted_at", "auto_submitted", "grading_status", "grading_error",
        "tests_total", "tests_passed", "percentage", "runs_count", "insights_status",
    )  # fmt: skip
