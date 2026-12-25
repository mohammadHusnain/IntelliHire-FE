from django.conf import settings
from rest_framework import serializers

from .models import AttemptStatus, Difficulty, GenerationStatus, InsightsStatus

DIFFICULTY_CHOICES = Difficulty.choices
# The one word the history list shows: how the questions are doing, then how the candidate's sittings are doing.
STATUS_CHOICES = [(value, value) for value in ("generating", "failed", "not_started", "in_progress", "completed")]


class CreateAssessmentSerializer(serializers.Serializer):
    """The assessment form."""

    title = serializers.CharField(max_length=150, help_text="For example: React.js Developer Assessment.")
    job_role = serializers.CharField(max_length=120, help_text="The position the assessment prepares for, for example Frontend Developer.")
    job_description = serializers.CharField(
        max_length=5000, required=False, allow_blank=True, default="",
        help_text="Responsibilities, requirements and expected skills. Optional: the questions follow it when it is given.",
    )  # fmt: skip
    skills = serializers.ListField(
        child=serializers.CharField(max_length=40), allow_empty=False, max_length=settings.ASSESSMENT_MAX_SKILLS,
        help_text="The technologies and skills to test, for example React.js, JavaScript, CSS.",
    )  # fmt: skip
    difficulty = serializers.ChoiceField(choices=DIFFICULTY_CHOICES)
    question_count = serializers.IntegerField(min_value=settings.ASSESSMENT_MIN_QUESTIONS, max_value=settings.ASSESSMENT_MAX_QUESTIONS)
    duration_minutes = serializers.IntegerField(min_value=settings.ASSESSMENT_MIN_MINUTES, max_value=settings.ASSESSMENT_MAX_MINUTES)
    instructions = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="", help_text="Optional focus areas for the questions.")

    def validate_title(self, value):
        value = " ".join(value.split())
        if not value:
            raise serializers.ValidationError("Enter a title.")
        return value

    def validate_job_role(self, value):
        value = " ".join(value.split())
        if not value:
            raise serializers.ValidationError("Enter the job role.")
        return value

    def validate_skills(self, value):
        seen, skills = set(), []
        for item in value:
            name = " ".join(item.split())
            if name and name.casefold() not in seen:
                seen.add(name.casefold())
                skills.append(name)
        if not skills:
            raise serializers.ValidationError("Add at least one technology or skill.")
        return skills


class AssessmentRowSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField()
    job_role = serializers.CharField()
    skills = serializers.ListField(child=serializers.CharField())
    difficulty = serializers.ChoiceField(choices=DIFFICULTY_CHOICES)
    question_count = serializers.IntegerField(help_text="How many questions were asked for.")
    duration_minutes = serializers.IntegerField()
    created_at = serializers.DateTimeField()
    generation_status = serializers.ChoiceField(choices=GenerationStatus.choices)
    generation_error = serializers.CharField(help_text="Why writing the questions failed (a code); empty otherwise.")
    status = serializers.ChoiceField(
        choices=STATUS_CHOICES,
        help_text="generating and failed describe the questions being written; the rest describe the candidate's sittings.",
    )
    attempts_count = serializers.IntegerField(help_text="Finished sittings.")
    latest_score = serializers.FloatField(allow_null=True, help_text="Percentage of the last finished sitting.")
    best_score = serializers.FloatField(allow_null=True)
    last_attempt_id = serializers.UUIDField(allow_null=True)
    open_attempt_id = serializers.UUIDField(allow_null=True, help_text="A sitting in progress, to resume.")


class SkillBreakdownSerializer(serializers.Serializer):
    skill = serializers.CharField()
    total = serializers.IntegerField()
    correct = serializers.IntegerField()
    percentage = serializers.FloatField()


class AttemptRowSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    assessment_id = serializers.UUIDField()
    assessment_title = serializers.CharField()
    number = serializers.IntegerField(help_text="1 for the first sitting of this assessment, 2 for the next, and so on.")
    status = serializers.ChoiceField(choices=AttemptStatus.choices)
    started_at = serializers.DateTimeField()
    submitted_at = serializers.DateTimeField(allow_null=True)
    auto_submitted = serializers.BooleanField(help_text="The time ran out.")
    total_questions = serializers.IntegerField()
    correct_count = serializers.IntegerField()
    percentage = serializers.FloatField(allow_null=True)
    time_taken_seconds = serializers.IntegerField(allow_null=True)
    skill_breakdown = SkillBreakdownSerializer(many=True)


class AssessmentDetailSerializer(AssessmentRowSerializer):
    job_description = serializers.CharField()
    instructions = serializers.CharField()
    generated_at = serializers.DateTimeField(allow_null=True)
    generated_questions = serializers.IntegerField(help_text="How many questions were actually written (can be fewer than asked for).")
    attempts = AttemptRowSerializer(many=True, help_text="Finished sittings, newest first, for comparing results.")


class PublicQuestionSerializer(serializers.Serializer):
    """A question as the candidate sees it during the test: no answer key, no explanation."""

    id = serializers.UUIDField()
    position = serializers.IntegerField()
    text = serializers.CharField()
    options = serializers.ListField(child=serializers.CharField())
    topic = serializers.CharField()
    difficulty = serializers.CharField()


class AttemptSerializer(serializers.Serializer):
    """A sitting for the test screen. The timer comes from `deadline` and `server_time`, never from the browser's clock alone."""

    id = serializers.UUIDField()
    assessment_id = serializers.UUIDField()
    title = serializers.CharField()
    number = serializers.IntegerField()
    status = serializers.ChoiceField(choices=AttemptStatus.choices)
    started_at = serializers.DateTimeField()
    deadline = serializers.DateTimeField()
    server_time = serializers.DateTimeField()
    remaining_seconds = serializers.IntegerField(help_text="0 once the sitting is over.")
    duration_minutes = serializers.IntegerField()
    total_questions = serializers.IntegerField()
    questions = PublicQuestionSerializer(many=True, help_text="Empty once the sitting is over: read the report instead.")
    answers = serializers.DictField(child=serializers.IntegerField(allow_null=True), help_text="Saved picks, by question id.")


class AnswerItemSerializer(serializers.Serializer):
    question_id = serializers.UUIDField()
    selected_index = serializers.IntegerField(min_value=0, max_value=3, allow_null=True, help_text="0 to 3, or null to clear the answer.")


class SaveAnswersSerializer(serializers.Serializer):
    answers = AnswerItemSerializer(many=True, allow_empty=False, max_length=settings.ASSESSMENT_MAX_QUESTIONS)


class SubmitSerializer(serializers.Serializer):
    answers = AnswerItemSerializer(many=True, required=False, max_length=settings.ASSESSMENT_MAX_QUESTIONS, help_text="Any picks not saved yet.")


class ReportQuestionSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    position = serializers.IntegerField()
    text = serializers.CharField()
    options = serializers.ListField(child=serializers.CharField())
    topic = serializers.CharField()
    difficulty = serializers.CharField()
    selected_index = serializers.IntegerField(allow_null=True)
    correct_index = serializers.IntegerField()
    result = serializers.ChoiceField(choices=["correct", "incorrect", "unanswered"])
    explanation = serializers.CharField()


class ReportSummarySerializer(serializers.Serializer):
    total_questions = serializers.IntegerField()
    correct = serializers.IntegerField()
    incorrect = serializers.IntegerField()
    unanswered = serializers.IntegerField()
    marks = serializers.IntegerField(help_text="One mark per correct answer.")
    percentage = serializers.FloatField(allow_null=True)


class PreviousAttemptSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    number = serializers.IntegerField()
    percentage = serializers.FloatField(allow_null=True)
    change = serializers.FloatField(help_text="Points gained (or lost, if negative) since that sitting.")


class ReportSkillSerializer(SkillBreakdownSerializer):
    change = serializers.FloatField(allow_null=True, help_text="Points moved since the previous sitting; null when it was not tested then.")


class SkillLevelsSerializer(serializers.Serializer):
    strong = serializers.ListField(child=serializers.CharField(), help_text="Skills at 75% or more, from the numbers.")
    weak = serializers.ListField(child=serializers.CharField(), help_text="Skills under 50%, from the numbers.")


class RecommendationSerializer(serializers.Serializer):
    topic = serializers.CharField()
    study = serializers.CharField()
    practice = serializers.CharField()


class InsightsSerializer(serializers.Serializer):
    summary = serializers.CharField()
    strengths = serializers.ListField(child=serializers.CharField())
    weaknesses = serializers.ListField(child=serializers.CharField())
    improvement_areas = serializers.ListField(child=serializers.CharField())
    recommendations = RecommendationSerializer(many=True)
    interview_focus = serializers.ListField(child=serializers.CharField())


class ReportSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    assessment_id = serializers.UUIDField()
    title = serializers.CharField()
    job_role = serializers.CharField()
    skills = serializers.ListField(child=serializers.CharField())
    difficulty = serializers.ChoiceField(choices=DIFFICULTY_CHOICES)
    number = serializers.IntegerField()
    started_at = serializers.DateTimeField()
    submitted_at = serializers.DateTimeField()
    auto_submitted = serializers.BooleanField()
    duration_minutes = serializers.IntegerField()
    time_taken_seconds = serializers.IntegerField()
    summary = ReportSummarySerializer()
    previous_attempt = PreviousAttemptSerializer(allow_null=True)
    skill_breakdown = ReportSkillSerializer(many=True)
    skill_levels = SkillLevelsSerializer()
    insights_status = serializers.ChoiceField(choices=InsightsStatus.choices, help_text="The AI words can arrive a few seconds after the numbers: poll while `generating`.")
    insights = InsightsSerializer(allow_null=True)
    next_difficulty = serializers.ChoiceField(choices=DIFFICULTY_CHOICES, help_text="Decided in code from the score.")
    next_difficulty_reason = serializers.CharField()
    questions = ReportQuestionSerializer(many=True)


class ProgressSkillSerializer(serializers.Serializer):
    skill = serializers.CharField()
    attempts = serializers.IntegerField()
    average = serializers.FloatField()
    latest = serializers.FloatField()
    previous = serializers.FloatField(allow_null=True)
    change = serializers.FloatField(allow_null=True)
    history = serializers.ListField(child=serializers.FloatField())


class ProgressPointSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    assessment_id = serializers.UUIDField()
    title = serializers.CharField()
    date = serializers.DateTimeField()
    score = serializers.FloatField()


class AssessmentProgressSerializer(serializers.Serializer):
    attempts = serializers.IntegerField()
    scores_over_time = ProgressPointSerializer(many=True)
    best_score = serializers.FloatField(allow_null=True)
    latest_score = serializers.FloatField(allow_null=True)
    average_score = serializers.FloatField(allow_null=True)
    trend = serializers.ChoiceField(choices=["improving", "flat", "declining"], allow_null=True, help_text="Null below 4 finished sittings.")
    skills = ProgressSkillSerializer(many=True, help_text="Weakest first.")
