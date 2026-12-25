from rest_framework import serializers

from .models import InterviewRole, InterviewType


class RoleSerializer(serializers.ModelSerializer):
    class Meta:
        model = InterviewRole
        fields = ["id", "slug", "title", "category", "description", "focus_skills"]
        read_only_fields = fields


FIELDS = ["Engineering", "Data", "Product", "Design", "Marketing", "Business", "Other"]
EXPERIENCE_LEVELS = ["entry", "mid", "senior"]
STYLES = ["general", "technical", "mixed"]


class InterviewDetailsSerializer(serializers.Serializer):
    """The pre-interview form: what the practice interview should be about."""

    field = serializers.ChoiceField(choices=FIELDS, help_text="The broad area, for example Engineering or Business.")
    role = serializers.CharField(max_length=100, help_text="The role to practise for: a catalog title or the candidate's own words.")
    focus = serializers.ListField(
        child=serializers.CharField(max_length=60), max_length=12, required=False, default=list,
        help_text="The stack, tools or specialisation to cover, for example React and Node.js, or B2B sales.",
    )  # fmt: skip
    experience_level = serializers.ChoiceField(choices=EXPERIENCE_LEVELS)
    style = serializers.ChoiceField(choices=STYLES, help_text="general (behavioural), technical, or mixed.")
    notes = serializers.CharField(max_length=500, required=False, allow_blank=True, default="", help_text="Anything else, in the candidate's own words.")


class CreateMockSerializer(serializers.Serializer):
    details = InterviewDetailsSerializer(help_text="The pre-interview form.")
    role_id = serializers.UUIDField(required=False, allow_null=True, help_text="Optional: the catalog role the `details.role` was picked from.")
    use_cv = serializers.BooleanField(default=False, help_text="Let the interviewer use your CV text (a profile CV is needed).")


class LiveTokenSerializer(serializers.Serializer):
    token = serializers.CharField(help_text="One-time credential for the first frame of the live websocket.")
    seconds = serializers.IntegerField(help_text="How long the call lasts.")


class MockRowSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    date = serializers.DateTimeField()
    role_title = serializers.CharField()
    interview_type = serializers.CharField()
    overall_score = serializers.FloatField(allow_null=True, help_text="0 to 100; empty until the feedback is ready.")
    status = serializers.CharField()
    feedback_status = serializers.ChoiceField(choices=["none", "generating", "ready", "partial", "failed"])
    answered_count = serializers.IntegerField()
    question_count = serializers.IntegerField()


class _TurnSerializer(serializers.Serializer):
    index = serializers.IntegerField()
    question_text = serializers.CharField()
    asked_at = serializers.DateTimeField()
    is_follow_up = serializers.BooleanField()


class _TranscriptSerializer(serializers.Serializer):
    index = serializers.IntegerField()
    question = serializers.CharField()
    answer = serializers.CharField()
    answer_source = serializers.CharField()
    score = serializers.FloatField(allow_null=True)
    feedback = serializers.CharField(allow_blank=True)
    criteria = serializers.DictField(child=serializers.FloatField())


class MockDetailSerializer(MockRowSerializer):
    use_cv = serializers.BooleanField()
    details = serializers.JSONField(help_text="The pre-interview form the session was created from.")
    live_seconds = serializers.IntegerField(help_text="How long the live call lasts.")
    target_role = serializers.DictField(allow_null=True)
    started_at = serializers.DateTimeField(allow_null=True)
    completed_at = serializers.DateTimeField(allow_null=True)
    feedback_message = serializers.CharField(allow_blank=True, help_text="What to tell the candidate about the feedback right now.")
    voice_available = serializers.BooleanField(help_text="Show the record button only when true.")
    disclaimer = serializers.CharField()
    current_turn = _TurnSerializer(allow_null=True, help_text="The question waiting for an answer while the session is open.")
    report = serializers.JSONField(allow_null=True, help_text="summary, strengths, weaknesses, suggestions, dimension_comments and the computed rubric_averages, once feedback exists.")
    transcript = _TranscriptSerializer(many=True)


class DimensionAveragesSerializer(serializers.DictField):
    child = serializers.FloatField()


class ScorePointSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    date = serializers.DateTimeField()
    score = serializers.FloatField()


class MockProgressSerializer(serializers.Serializer):
    scored_sessions = serializers.IntegerField()
    scores_over_time = ScorePointSerializer(many=True)
    dimension_averages = DimensionAveragesSerializer(help_text="Average 0 to 10 per rubric dimension over the last 10 scored sessions.")
    metric_averages = DimensionAveragesSerializer(help_text="Average 0 to 10 per interview KPI over the last 10 scored sessions.")
    best_score = serializers.FloatField(allow_null=True)
    latest_score = serializers.FloatField(allow_null=True)
    trend = serializers.ChoiceField(choices=["improving", "flat", "declining"], allow_null=True, help_text="Last 3 scores against the 3 before; null below 4 scored sessions.")
