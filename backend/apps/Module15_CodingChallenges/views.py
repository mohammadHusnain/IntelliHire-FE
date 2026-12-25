"""Candidate endpoints (JWT, role candidate). Thin: they find the caller's own record and call a service."""
from django.db.models import Exists, OuterRef, Q
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework import status as http
from rest_framework.exceptions import NotFound
from rest_framework.generics import GenericAPIView
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from apps.common.errors import ApiError
from apps.common.pagination import StandardPagination
from apps.common.permissions import IsCandidate
from apps.Module5_Foundation.serializers import ErrorSerializer

from . import languages
from .execution.base import ExecutionUnavailable, get_executor
from .models import AttemptStatus, CodingAttempt, CodingChallenge, GenerationStatus, GradingStatus, InsightsStatus
from .serializers import (
    CodingAttemptRowSerializer,
    CodingAttemptSerializer,
    CodingChallengeDetailSerializer,
    CodingChallengeRowSerializer,
    CreateChallengeSerializer,
    CodingLanguagesSerializer,
    CodingProgressSerializer,
    CodingReportSerializer,
    CodingRunResponseSerializer,
    CodingRunSerializer,
    CodingSaveCodeSerializer,
    CodingSubmitSerializer,
)
from .services import attempts, dispatch, generation, history

NOT_YOURS = OpenApiResponse(ErrorSerializer, description="No such challenge or attempt, or it is not yours.")
STATUSES = ["generating", "failed", "not_started", "in_progress", "completed"]
CLOSED = OpenApiResponse(ErrorSerializer, description="The sitting is over (code `attempt_closed`).")


class _CodingView(GenericAPIView):
    permission_classes = [IsCandidate]
    filter_backends = []
    pagination_class = None
    queryset = CodingChallenge.objects.none()

    def challenge(self, request, challenge_id):
        found = history.with_attempts(history.mine(request.user)).filter(pk=challenge_id).first()
        if found is None:
            raise NotFound("Challenge not found.")
        return found

    def attempt(self, request, attempt_id):
        found = CodingAttempt.objects.select_related("challenge").filter(pk=attempt_id, challenge__owner=request.user, challenge__deleted_at__isnull=True).first()
        if found is None:
            raise NotFound("Attempt not found.")
        return found


class LanguagesView(_CodingView):
    serializer_class = CodingLanguagesSerializer

    @extend_schema(
        summary="The languages and whether code can be run right now",
        description="`execution_ready` is false (with the reason in `execution_error`) when no sandbox is configured: challenges cannot be created or graded until it is.",
        responses={200: CodingLanguagesSerializer},
    )
    def get(self, request):
        executor, error = None, ""
        try:
            executor = get_executor()
        except ExecutionUnavailable as exc:
            error = exc.code
        items = [
            {"id": lang.id, "label": lang.label, "editor": lang.editor, "starter": lang.starter, "available": bool(executor and executor.available(lang.id))}
            for lang in languages.LANGUAGES.values()
        ]
        return Response({"execution_ready": executor is not None, "execution_error": error, "languages": items})


class ChallengeListCreateView(_CodingView):
    serializer_class = CodingChallengeRowSerializer
    pagination_class = StandardPagination
    throttle_scope = "coding_create"

    def get_throttles(self):
        return [ScopedRateThrottle()] if self.request.method == "POST" else []

    @extend_schema(
        summary="My coding challenges, newest first",
        parameters=[
            OpenApiParameter("status", str, enum=STATUSES, required=False, description="generating, failed, not_started, in_progress or completed."),
            OpenApiParameter("language", str, enum=list(languages.LANGUAGES), required=False),
            OpenApiParameter("q", str, required=False, description="Search the title and the topic."),
        ],
        responses={200: CodingChallengeRowSerializer(many=True), 400: OpenApiResponse(ErrorSerializer, description="Unknown status or language (code `invalid_filter`).")},
    )
    def get(self, request):
        sittings = CodingAttempt.objects.filter(challenge=OuterRef("pk"))
        queryset = history.mine(request.user).annotate(
            has_open=Exists(sittings.filter(status=AttemptStatus.IN_PROGRESS)), has_done=Exists(sittings.filter(status=AttemptStatus.SUBMITTED))
        )
        value = request.query_params.get("status")
        if value:
            ready = Q(generation_status=GenerationStatus.READY)
            filters = {
                "generating": Q(generation_status=GenerationStatus.GENERATING),
                "failed": Q(generation_status=GenerationStatus.FAILED),
                "not_started": ready & Q(has_open=False, has_done=False),
                "in_progress": ready & Q(has_open=True),
                "completed": ready & Q(has_open=False, has_done=True),
            }
            if value not in filters:
                raise ApiError("Unknown status.", "invalid_filter", 400)
            queryset = queryset.filter(filters[value])
        language = request.query_params.get("language")
        if language:
            if language not in languages.LANGUAGES:
                raise ApiError("Unknown language.", "invalid_filter", 400)
            queryset = queryset.filter(language=language)
        term = (request.query_params.get("q") or "").strip()
        if term:
            queryset = queryset.filter(Q(title__icontains=term) | Q(topic__icontains=term))
        page = self.paginate_queryset(history.with_attempts(queryset))
        return self.get_paginated_response(CodingChallengeRowSerializer([history.row(c) for c in page], many=True).data)

    @extend_schema(
        summary="Create a coding challenge",
        description=(
            "Stores the form and starts writing the problem in the background (the model writes it, then its tests are checked "
            "by running a reference solution); the response is the challenge with `generation_status` `generating`. Poll "
            "`GET /candidate/coding/challenges/{id}/` until it is `ready` (or `failed`, with a reason in `generation_error`). One "
            "challenge is written at a time (409 `generation_in_progress`) and the number per 24 hours is limited (429 `daily_limit`)."
        ),
        request=CreateChallengeSerializer,
        responses={
            201: CodingChallengeDetailSerializer, 400: OpenApiResponse(description="Invalid input."),
            409: OpenApiResponse(description="Another challenge is still being written: {detail, code: generation_in_progress, challenge_id}."),
            429: OpenApiResponse(description="Limit reached: {detail, code: daily_limit, resets_at}."),
        },  # fmt: skip
    )
    def post(self, request):
        data = CreateChallengeSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        try:
            challenge = generation.create(request.user, data.validated_data)
        except generation.GenerationInProgress as exc:
            return Response(
                {"detail": "Another challenge is still being written. Wait for it to finish.", "code": "generation_in_progress", "challenge_id": exc.challenge_id},
                status=http.HTTP_409_CONFLICT,
            )
        except generation.DailyLimitReached as exc:
            wait = max(1, int((exc.resets_at - timezone.now()).total_seconds()))
            return Response(
                {"detail": "You have reached the limit of new challenges for today. Try again later.", "code": "daily_limit", "resets_at": exc.resets_at},
                status=http.HTTP_429_TOO_MANY_REQUESTS, headers={"Retry-After": str(wait)},
            )
        dispatch.generation(challenge.pk)
        return Response(history.detail(self.challenge(request, challenge.pk)), status=http.HTTP_201_CREATED)


class ChallengeDetailView(_CodingView):
    serializer_class = CodingChallengeDetailSerializer

    @extend_schema(
        summary="One challenge",
        description="The form, the state of the problem and the finished sittings. The problem itself is only sent inside a sitting.",
        responses={200: CodingChallengeDetailSerializer, 404: NOT_YOURS},
    )
    def get(self, request, challenge_id):
        return Response(history.detail(self.challenge(request, challenge_id)))

    @extend_schema(
        summary="Delete a challenge",
        description="Removes the problem, its tests, every sitting and the text you wrote. An empty record stays so deleting cannot reset the daily limit.",
        responses={204: OpenApiResponse(description="Deleted."), 404: NOT_YOURS},
    )
    def delete(self, request, challenge_id):
        generation.delete(self.challenge(request, challenge_id), request.user)
        return Response(status=http.HTTP_204_NO_CONTENT)


class ChallengeRegenerateView(_CodingView):
    serializer_class = CodingChallengeDetailSerializer

    @extend_schema(
        summary="Write the problem again after a failure",
        request=None,
        responses={
            202: CodingChallengeDetailSerializer, 404: NOT_YOURS,
            409: OpenApiResponse(ErrorSerializer, description="Not failed (code `not_failed`), or another one is being written (code `generation_in_progress`)."),
        },  # fmt: skip
    )
    def post(self, request, challenge_id):
        challenge = self.challenge(request, challenge_id)
        try:
            queued = generation.retry(challenge)
        except generation.GenerationInProgress:
            raise ApiError("Another challenge is still being written.", "generation_in_progress", 409)
        if not queued:
            raise ApiError("Only a challenge whose problem failed can be written again.", "not_failed", 409)
        dispatch.generation(challenge.pk)
        return Response(history.detail(self.challenge(request, challenge_id)), status=http.HTTP_202_ACCEPTED)


class ChallengeAttemptsView(_CodingView):
    serializer_class = CodingAttemptRowSerializer

    @extend_schema(
        summary="The finished sittings of one challenge, oldest first",
        responses={200: CodingAttemptRowSerializer(many=True), 404: NOT_YOURS},
    )
    def get(self, request, challenge_id):
        challenge = self.challenge(request, challenge_id)
        done = CodingAttempt.objects.filter(challenge=challenge, status=AttemptStatus.SUBMITTED).order_by("number")
        return Response([history.attempt_row(a, challenge) for a in done])

    @extend_schema(
        summary="Start (or resume) a sitting",
        description=(
            "The countdown starts now, not when the problem was written. If a sitting is already open it is returned (200) so a "
            "reload resumes it; a new one is 201. The problem carries the visible tests only. 409 `challenge_not_ready` until it is written."
        ),
        request=None,
        responses={201: CodingAttemptSerializer, 200: CodingAttemptSerializer, 404: NOT_YOURS, 409: OpenApiResponse(ErrorSerializer, description="Problem not ready (code `challenge_not_ready`).")},
    )
    def post(self, request, challenge_id):
        challenge = self.challenge(request, challenge_id)
        attempt, created = attempts.start(challenge)
        attempt = CodingAttempt.objects.select_related("challenge").get(pk=attempt.pk)
        return Response(history.attempt_payload(attempt), status=http.HTTP_201_CREATED if created else http.HTTP_200_OK)


class AttemptListView(_CodingView):
    serializer_class = CodingAttemptRowSerializer
    pagination_class = StandardPagination

    @extend_schema(
        summary="All my finished sittings, newest first",
        parameters=[
            OpenApiParameter("challenge", str, required=False, description="Only the sittings of this challenge id."),
            OpenApiParameter("language", str, enum=list(languages.LANGUAGES), required=False),
        ],
        responses={200: CodingAttemptRowSerializer(many=True), 400: OpenApiResponse(ErrorSerializer, description="Bad filter (code `invalid_filter`).")},
    )
    def get(self, request):
        queryset = (
            CodingAttempt.objects.filter(challenge__owner=request.user, challenge__deleted_at__isnull=True, status=AttemptStatus.SUBMITTED)
            .select_related("challenge").order_by("-submitted_at", "-id")
        )  # fmt: skip
        value = request.query_params.get("challenge")
        if value:
            try:
                queryset = queryset.filter(challenge_id=serializers.UUIDField().to_internal_value(value))
            except serializers.ValidationError:
                raise ApiError("Not a valid challenge id.", "invalid_filter", 400)
        language = request.query_params.get("language")
        if language:
            if language not in languages.LANGUAGES:
                raise ApiError("Unknown language.", "invalid_filter", 400)
            queryset = queryset.filter(challenge__language=language)
        page = self.paginate_queryset(queryset)
        return self.get_paginated_response(CodingAttemptRowSerializer([history.attempt_row(a) for a in page], many=True).data)


class ProgressView(_CodingView):
    serializer_class = CodingProgressSerializer

    @extend_schema(
        summary="Performance across all my graded sittings",
        description="Scores over time, best, latest and average, the trend, and each language's results. Computed in code.",
        responses={200: CodingProgressSerializer},
    )
    def get(self, request):
        return Response(history.progress(request.user))


class AttemptDetailView(_CodingView):
    serializer_class = CodingAttemptSerializer

    @extend_schema(
        summary="A sitting, for the editor screen",
        description=(
            "While open: the problem (statement and visible tests, never the hidden tests), the saved code and the time left. If the "
            "time has run out the sitting is closed first and this returns `status` `submitted` with no problem: read the report."
        ),
        responses={200: CodingAttemptSerializer, 404: NOT_YOURS},
    )
    def get(self, request, attempt_id):
        attempt = self.attempt(request, attempt_id)
        attempts.settle(attempt.pk)
        attempt = CodingAttempt.objects.select_related("challenge").get(pk=attempt.pk)
        return Response(history.attempt_payload(attempt))


class AttemptCodeView(_CodingView):
    serializer_class = CodingSaveCodeSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "coding_save"

    @extend_schema(
        summary="Save the code while working",
        description="Send the editor's content as you type, so a closed tab loses nothing. 409 `attempt_closed` once the time is up or the sitting was submitted.",
        request=CodingSaveCodeSerializer,
        responses={
            200: inline_serializer("SavedCode", {"saved_at": serializers.DateTimeField(), "remaining_seconds": serializers.IntegerField()}),
            404: NOT_YOURS, 409: CLOSED,
        },  # fmt: skip
    )
    def put(self, request, attempt_id):
        attempt = self.attempt(request, attempt_id)
        data = CodingSaveCodeSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        saved = attempts.save_code(attempt.pk, data.validated_data["code"])
        return Response({"saved_at": saved.code_saved_at, "remaining_seconds": attempts.remaining_seconds(saved, timezone.now())})


class AttemptRunView(_CodingView):
    serializer_class = CodingRunSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "coding_run"

    @extend_schema(
        summary="Run the code",
        description=(
            "Runs the code on the visible tests and returns, for each, the input, the expected output, what the program printed and any "
            "compile or runtime error. Send `stdin` to run it once on your own input instead. Hidden tests are never run here. The code "
            "is kept as the saved code. A limited number of runs per sitting (409 `run_limit`); 503 when no sandbox is available."
        ),
        request=CodingRunSerializer,
        responses={
            200: CodingRunResponseSerializer, 404: NOT_YOURS,
            409: OpenApiResponse(ErrorSerializer, description="The sitting is over (code `attempt_closed`) or the runs are used up (code `run_limit`)."),
            503: OpenApiResponse(ErrorSerializer, description="Code cannot be run right now (code `execution_unavailable`, `language_unavailable`, ...)."),
        },  # fmt: skip
    )
    def post(self, request, attempt_id):
        attempt = self.attempt(request, attempt_id)
        data = CodingRunSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        return Response(attempts.run(attempt.pk, data.validated_data["code"], data.validated_data.get("stdin")))


class AttemptSubmitView(_CodingView):
    serializer_class = CodingReportSerializer

    @extend_schema(
        summary="Submit the solution",
        description=(
            "Freezes the code and starts grading it against every test (visible and hidden) in the background; the response is the report "
            "with `grading_status` `grading`: poll `GET .../report/` until `graded`. Code sent here is kept if it arrives within a few seconds "
            "of the deadline. Repeating the call returns the same report. After the deadline the sitting is closed as `auto_submitted`."
        ),
        request=CodingSubmitSerializer, responses={200: CodingReportSerializer, 404: NOT_YOURS},
    )
    def post(self, request, attempt_id):
        attempt = self.attempt(request, attempt_id)
        data = CodingSubmitSerializer(data=request.data or {})
        data.is_valid(raise_exception=True)
        done = attempts.submit(attempt.pk, data.validated_data.get("code"))
        return Response(history.report(CodingAttempt.objects.select_related("challenge").get(pk=done.pk)))


class AttemptReportView(_CodingView):
    serializer_class = CodingReportSerializer

    @extend_schema(
        summary="The report of a finished sitting",
        description="The score, every test (hidden ones as verdicts only), the code, the performance, the runs, and the AI review. Only after submission: 409 `attempt_in_progress` before that.",
        responses={200: CodingReportSerializer, 404: NOT_YOURS, 409: OpenApiResponse(ErrorSerializer, description="Still in progress (code `attempt_in_progress`).")},
    )
    def get(self, request, attempt_id):
        attempt = self.attempt(request, attempt_id)
        attempt = attempts.settle(attempt.pk)
        if attempt.status != AttemptStatus.SUBMITTED:
            raise ApiError("Submit your solution to see the report.", "attempt_in_progress", 409)
        return Response(history.report(CodingAttempt.objects.select_related("challenge").get(pk=attempt.pk)))


class GradingRetryView(_CodingView):
    serializer_class = CodingReportSerializer

    @extend_schema(
        summary="Run the tests again after a failure",
        request=None,
        responses={
            202: inline_serializer("GradingQueued", {"grading_status": serializers.ChoiceField(choices=GradingStatus.choices)}), 404: NOT_YOURS,
            409: OpenApiResponse(ErrorSerializer, description="Nothing to retry (code `not_failed`)."),
        },  # fmt: skip
    )
    def post(self, request, attempt_id):
        attempt = self.attempt(request, attempt_id)
        if not attempts.retry_grading(attempt.pk):
            raise ApiError("Grading did not fail, so there is nothing to retry.", "not_failed", 409)
        return Response({"grading_status": GradingStatus.GRADING}, status=http.HTTP_202_ACCEPTED)


class InsightsRetryView(_CodingView):
    serializer_class = CodingReportSerializer

    @extend_schema(
        summary="Ask for the AI review again after a failure",
        request=None,
        responses={
            202: inline_serializer("CodingInsightsQueued", {"insights_status": serializers.ChoiceField(choices=InsightsStatus.choices)}), 404: NOT_YOURS,
            409: OpenApiResponse(ErrorSerializer, description="Nothing to retry (code `not_failed`)."),
        },  # fmt: skip
    )
    def post(self, request, attempt_id):
        attempt = self.attempt(request, attempt_id)
        if not attempts.retry_insights(attempt.pk):
            raise ApiError("The review did not fail, so there is nothing to retry.", "not_failed", 409)
        return Response({"insights_status": InsightsStatus.GENERATING}, status=http.HTTP_202_ACCEPTED)
