from django.contrib import admin

from .models import Assessment, AssessmentAttempt, AssessmentQuestion


class _ReadOnly(admin.ModelAdmin):
    """Candidates' practice material is private: staff may look, not edit."""

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


@admin.register(Assessment)
class AssessmentAdmin(_ReadOnly):
    list_display = ("id", "owner", "difficulty", "question_count", "generation_status", "created_at", "deleted_at")
    list_filter = ("generation_status", "difficulty")
    # The text a candidate wrote (title, role, description, instructions) is deliberately not shown.
    fields = ("owner", "difficulty", "question_count", "duration_minutes", "generation_status", "generation_error", "created_at", "deleted_at")


@admin.register(AssessmentAttempt)
class AssessmentAttemptAdmin(_ReadOnly):
    list_display = ("id", "assessment", "number", "status", "percentage", "auto_submitted", "started_at")
    list_filter = ("status", "insights_status", "auto_submitted")
    fields = ("assessment", "number", "status", "started_at", "deadline", "submitted_at", "auto_submitted", "percentage", "insights_status")


admin.site.register(AssessmentQuestion, type("AssessmentQuestionAdmin", (_ReadOnly,), {"list_display": ("assessment", "position", "topic", "difficulty"), "fields": ("assessment", "position", "topic", "difficulty")}))
