from django.conf import settings
from rest_framework import serializers

from .languages import LANGUAGE_CHOICES
from .models import AttemptStatus, CaseStatus, Difficulty, GenerationStatus, GradingStatus, InsightsStatus, Kind, RunKind

STATUS_CHOICES = [(value, value) for value in ("generating", "failed", "not_started", "in_progress", "completed")]
OUTCOME_CHOICES = [(value, value) for value in ("passed", "failed", "error", "timeout", "memory", "compile_error")]


class CreateChallengeSerializer(serializers.Serializer):
    """The form: pick a language, a level and a time."""

    language = serializers.ChoiceField(choices=LANGUAGE_CHOICES)
    difficulty = serializers.ChoiceField(choices=Difficulty.choices)
    kind = serializers.ChoiceField(choices=Kind.choices, required=False, default=Kind.MIXED.value, help_text="What sort of problem. SQL is always a database problem.")
    topic = serializers.CharField(max_length=120, required=False, allow_blank=True, default="", help_text="Optional: something to practise, for example 'sliding window' or 'JOINs'.")
    notes = serializers.CharField(max_length=500, required=False, allow_blank=True, default="", help_text="Optional extra instructions for the problem.")
    duration_minutes = serializers.IntegerField(min_value=settings.CODING_MIN_MINUTES, max_value=settings.CODING_MAX_MINUTES)

    def validate(self, attrs):
        sql, kind = attrs["language"] == "sql", attrs["kind"]
        if sql and kind not in (Kind.DATABASE.value, Kind.MIXED.value):
            raise serializers.ValidationError({"kind": ["SQL challenges are database problems."]})
        if not sql and kind == Kind.DATABASE.value:
            raise serializers.ValidationError({"kind": ["Database problems are written in SQL."]})
        if sql:
            attrs["kind"] = Kind.DATABASE.value
        attrs["topic"] = " ".join(attrs["topic"].split())
        attrs["notes"] = attrs["notes"].strip()
        return attrs


class CodingLanguageSerializer(serializers.Serializer):
    id = serializers.ChoiceField(choices=LANGUAGE_CHOICES)
    label = serializers.CharField()
    editor = serializers.CharField(help_text="The editor mode to load.")
    starter = serializers.CharField(help_text="A small starting program, shown before a problem exists.")
    available = serializers.BooleanField(help_text="Whether code in this language can be run right now.")


class CodingLanguagesSerializer(serializers.Serializer):
    execution_ready = serializers.BooleanField(help_text="False when no sandbox is configured: challenges cannot be created or graded.")
    execution_error = serializers.CharField(help_text="Why not, as a code; empty when ready.")
    languages = CodingLanguageSerializer(many=True)


class CodingAttemptRowSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    challenge_id = serializers.UUIDField()
    title = serializers.CharField()
    language = serializers.ChoiceField(choices=LANGUAGE_CHOICES)
    difficulty = serializers.ChoiceField(choices=Difficulty.choices)
    kind = serializers.ChoiceField(choices=Kind.choices)
    number = serializers.IntegerField(help_text="1 for the first sitting of this challenge, 2 for the next, and so on.")
    status = serializers.ChoiceField(choices=AttemptStatus.choices)
    started_at = serializers.DateTimeField()
    submitted_at = serializers.DateTimeField(allow_null=True)
    auto_submitted = serializers.BooleanField(help_text="The time ran out.")
    grading_status = serializers.ChoiceField(choices=GradingStatus.choices)
    tests_total = serializers.IntegerField()
    tests_passed = serializers.IntegerField()
    percentage = serializers.FloatField(allow_null=True)
    time_taken_seconds = serializers.IntegerField(allow_null=True)
    runs_count = serializers.IntegerField()
    performance_rating = serializers.CharField(allow_null=True, help_text="fast, acceptable, slow or too_slow; null until graded.")


class CodingChallengeRowSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField(help_text="Empty until the problem has been written.")
    language = serializers.ChoiceField(choices=LANGUAGE_CHOICES)
    difficulty = serializers.ChoiceField(choices=Difficulty.choices)
    kind = serializers.ChoiceField(choices=Kind.choices)
    topic = serializers.CharField()
    duration_minutes = serializers.IntegerField()
    created_at = serializers.DateTimeField()
    generation_status = serializers.ChoiceField(choices=GenerationStatus.choices)
    generation_error = serializers.CharField(help_text="Why writing the problem failed (a code); empty otherwise.")
    status = serializers.ChoiceField(choices=STATUS_CHOICES, help_text="generating and failed describe the problem being written; the rest describe the candidate's sittings.")
    attempts_count = serializers.IntegerField(help_text="Finished sittings.")
    latest_score = serializers.FloatField(allow_null=True)
    best_score = serializers.FloatField(allow_null=True)
    last_attempt_id = serializers.UUIDField(allow_null=True)
    open_attempt_id = serializers.UUIDField(allow_null=True, help_text="A sitting in progress, to resume.")


class CodingChallengeDetailSerializer(CodingChallengeRowSerializer):
    notes = serializers.CharField()
    generated_at = serializers.DateTimeField(allow_null=True)
    tests_count = serializers.IntegerField(help_text="How many tests grade the problem (visible and hidden).")
    attempts = CodingAttemptRowSerializer(many=True, help_text="Finished sittings, newest first.")


class CodingVisibleTestSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    position = serializers.IntegerField()
    input = serializers.CharField(help_text="What the program reads. For SQL, the script that fills the tables for this test.")
    expected_output = serializers.CharField()
    note = serializers.CharField()


class CodingProblemSerializer(serializers.Serializer):
    """The problem as a candidate may read it during the sitting: no hidden tests, no reference solution."""

    title = serializers.CharField()
    language = serializers.ChoiceField(choices=LANGUAGE_CHOICES)
    editor = serializers.CharField()
    difficulty = serializers.ChoiceField(choices=Difficulty.choices)
    kind = serializers.ChoiceField(choices=Kind.choices)
    statement = serializers.CharField(help_text="Plain text; line breaks are kept.")
    input_format = serializers.CharField()
    output_format = serializers.CharField()
    constraints = serializers.ListField(child=serializers.CharField())
    sql_schema = serializers.CharField(help_text="SQL only: the tables every test starts from.")
    order_matters = serializers.BooleanField(help_text="SQL only: whether the order of the rows is checked.")
    visible_tests = CodingVisibleTestSerializer(many=True)
    hidden_tests_count = serializers.IntegerField(help_text="How many more tests grade the submission. Their data is never sent.")


class CodingAttemptSerializer(serializers.Serializer):
    """A sitting for the editor screen. The timer comes from `deadline` and `server_time`, never from the browser's clock alone."""

    id = serializers.UUIDField()
    challenge_id = serializers.UUIDField()
    number = serializers.IntegerField()
    status = serializers.ChoiceField(choices=AttemptStatus.choices)
    started_at = serializers.DateTimeField()
    deadline = serializers.DateTimeField()
    server_time = serializers.DateTimeField()
    remaining_seconds = serializers.IntegerField(help_text="0 once the sitting is over.")
    duration_minutes = serializers.IntegerField()
    code = serializers.CharField(help_text="The saved code (the starting code at first).")
    runs_count = serializers.IntegerField()
    runs_left = serializers.IntegerField()
    grading_status = serializers.ChoiceField(choices=GradingStatus.choices)
    problem = CodingProblemSerializer(allow_null=True, help_text="Null once the sitting is over: read the report instead.")


class CodingSaveCodeSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=settings.CODING_MAX_CODE_CHARS, allow_blank=True, trim_whitespace=False)


class CodingRunSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=settings.CODING_MAX_CODE_CHARS, allow_blank=True, trim_whitespace=False)
    stdin = serializers.CharField(
        max_length=settings.CODING_MAX_STDIN_CHARS, required=False, allow_blank=True, trim_whitespace=False,
        help_text="Send this to run the code once on your own input instead of the visible tests. For SQL it is extra INSERT statements.",
    )  # fmt: skip


class CodingSubmitSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=settings.CODING_MAX_CODE_CHARS, required=False, allow_blank=True, trim_whitespace=False, help_text="The final code, if not saved yet.")


class CodingRunTestResultSerializer(serializers.Serializer):
    test_id = serializers.UUIDField()
    position = serializers.IntegerField()
    status = serializers.ChoiceField(choices=CaseStatus.choices)
    time_ms = serializers.IntegerField()
    memory_kb = serializers.IntegerField(allow_null=True)
    input = serializers.CharField()
    expected_output = serializers.CharField()
    actual = serializers.CharField(help_text="What the program printed.")
    error = serializers.CharField(help_text="The compiler or runtime error; empty when the test passed.")


class CodingCustomRunSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=[(v, v) for v in ("ok", "compile_error", "runtime_error", "timeout", "memory")])
    stdout = serializers.CharField()
    stderr = serializers.CharField()
    time_ms = serializers.IntegerField()
    memory_kb = serializers.IntegerField(allow_null=True)


class CodingRunResponseSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=RunKind.choices)
    results = CodingRunTestResultSerializer(many=True, required=False, help_text="With the visible tests: one entry per test.")
    passed = serializers.IntegerField(required=False)
    total = serializers.IntegerField(required=False)
    outcome = serializers.ChoiceField(choices=OUTCOME_CHOICES, required=False, help_text="The worst thing seen, or passed.")
    custom = CodingCustomRunSerializer(required=False, help_text="With your own input: what the program did.")
    runs_left = serializers.IntegerField()


class CodingReportTestSerializer(serializers.Serializer):
    """A hidden test has only the first six fields."""

    id = serializers.UUIDField()
    position = serializers.IntegerField()
    visible = serializers.BooleanField()
    status = serializers.ChoiceField(choices=CaseStatus.choices)
    time_ms = serializers.IntegerField()
    memory_kb = serializers.IntegerField(allow_null=True)
    input = serializers.CharField(required=False)
    expected_output = serializers.CharField(required=False)
    actual_output = serializers.CharField(required=False)
    error = serializers.CharField(required=False)
    note = serializers.CharField(required=False)


class CodingReportSummarySerializer(serializers.Serializer):
    tests_total = serializers.IntegerField()
    tests_passed = serializers.IntegerField()
    tests_failed = serializers.IntegerField()
    percentage = serializers.FloatField(help_text="The share of tests passed: the score.")
    visible_passed = serializers.IntegerField()
    visible_total = serializers.IntegerField()
    hidden_passed = serializers.IntegerField()
    hidden_total = serializers.IntegerField()


class CodingPerformanceSerializer(serializers.Serializer):
    max_time_ms = serializers.IntegerField()
    average_time_ms = serializers.IntegerField()
    time_limit_ms = serializers.IntegerField()
    max_memory_kb = serializers.IntegerField(allow_null=True, help_text="Null when the sandbox does not report memory.")
    memory_limit_kb = serializers.IntegerField()
    rating = serializers.ChoiceField(choices=[(v, v) for v in ("fast", "acceptable", "slow", "too_slow")], help_text="The slowest test against the time limit.")


class CodingReportRunSerializer(serializers.Serializer):
    at = serializers.DateTimeField()
    kind = serializers.ChoiceField(choices=RunKind.choices)
    passed = serializers.IntegerField()
    total = serializers.IntegerField()
    outcome = serializers.CharField()


class CodingPreviousAttemptSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    number = serializers.IntegerField()
    percentage = serializers.FloatField(allow_null=True)
    change = serializers.FloatField(help_text="Points gained (or lost, if negative) since that sitting.")


class CodingComplexitySerializer(serializers.Serializer):
    time = serializers.CharField()
    space = serializers.CharField()
    comment = serializers.CharField()


class CodingCodeQualitySerializer(serializers.Serializer):
    rating = serializers.ChoiceField(choices=[(v, v) for v in ("excellent", "good", "fair", "needs_work")])
    notes = serializers.ListField(child=serializers.CharField())


class CodingAlternativeSerializer(serializers.Serializer):
    title = serializers.CharField()
    description = serializers.CharField()
    code = serializers.CharField(required=False)


class CodingInsightsSerializer(serializers.Serializer):
    summary = serializers.CharField()
    correctness = serializers.CharField()
    complexity = CodingComplexitySerializer(help_text="The model's estimate.")
    code_quality = CodingCodeQualitySerializer()
    strengths = serializers.ListField(child=serializers.CharField())
    weaknesses = serializers.ListField(child=serializers.CharField())
    optimizations = serializers.ListField(child=serializers.CharField())
    best_practices = serializers.ListField(child=serializers.CharField())
    alternative_solutions = CodingAlternativeSerializer(many=True)
    improvement_areas = serializers.ListField(child=serializers.CharField())
    next_steps = serializers.ListField(child=serializers.CharField())


class CodingReportSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    challenge_id = serializers.UUIDField()
    number = serializers.IntegerField()
    title = serializers.CharField()
    language = serializers.ChoiceField(choices=LANGUAGE_CHOICES)
    editor = serializers.CharField()
    difficulty = serializers.ChoiceField(choices=Difficulty.choices)
    kind = serializers.ChoiceField(choices=Kind.choices)
    statement = serializers.CharField()
    input_format = serializers.CharField()
    output_format = serializers.CharField()
    constraints = serializers.ListField(child=serializers.CharField())
    sql_schema = serializers.CharField()
    started_at = serializers.DateTimeField()
    submitted_at = serializers.DateTimeField()
    auto_submitted = serializers.BooleanField()
    duration_minutes = serializers.IntegerField()
    time_taken_seconds = serializers.IntegerField()
    grading_status = serializers.ChoiceField(choices=GradingStatus.choices, help_text="The tests run just after submitting: poll while `grading`.")
    grading_error = serializers.CharField()
    code = serializers.CharField(help_text="The submitted code.")
    summary = CodingReportSummarySerializer(allow_null=True, help_text="Null until graded.")
    tests = CodingReportTestSerializer(many=True, help_text="Empty until graded. Hidden tests carry only the verdict and the time.")
    compile_error = serializers.CharField()
    performance = CodingPerformanceSerializer(allow_null=True)
    runs_count = serializers.IntegerField()
    runs = CodingReportRunSerializer(many=True, help_text="Every time the candidate pressed Run, oldest first.")
    previous_attempt = CodingPreviousAttemptSerializer(allow_null=True)
    insights_status = serializers.ChoiceField(choices=InsightsStatus.choices, help_text="The AI review arrives a few seconds after the score: poll while `generating`.")
    insights = CodingInsightsSerializer(allow_null=True)
    next_difficulty = serializers.ChoiceField(choices=Difficulty.choices, allow_null=True, help_text="Decided in code from the score.")
    next_difficulty_reason = serializers.CharField()


class CodingProgressPointSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    challenge_id = serializers.UUIDField()
    title = serializers.CharField()
    language = serializers.ChoiceField(choices=LANGUAGE_CHOICES)
    date = serializers.DateTimeField()
    score = serializers.FloatField()


class CodingProgressLanguageSerializer(serializers.Serializer):
    language = serializers.ChoiceField(choices=LANGUAGE_CHOICES)
    attempts = serializers.IntegerField()
    average = serializers.FloatField()
    best = serializers.FloatField()
    latest = serializers.FloatField()


class CodingProgressSerializer(serializers.Serializer):
    attempts = serializers.IntegerField()
    scores_over_time = CodingProgressPointSerializer(many=True)
    best_score = serializers.FloatField(allow_null=True)
    latest_score = serializers.FloatField(allow_null=True)
    average_score = serializers.FloatField(allow_null=True)
    trend = serializers.ChoiceField(choices=["improving", "flat", "declining"], allow_null=True, help_text="Null below 4 graded sittings.")
    languages = CodingProgressLanguageSerializer(many=True, help_text="Most practised first.")
