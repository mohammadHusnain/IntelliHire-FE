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

from .models import Assessment, AssessmentAttempt, AttemptStatus, GenerationStatus, InsightsStatus
from .serializers import (
    AssessmentDetailSerializer,
    AssessmentRowSerializer,
    AttemptRowSerializer,
    AttemptSerializer,
    CreateAssessmentSerializer,
    AssessmentProgressSerializer,
    ReportSerializer,
    SaveAnswersSerializer,
    SubmitSerializer,
)
from .services import attempts, generation, history

NOT_YOURS = OpenApiResponse(ErrorSerializer, description="No such assessment or attempt, or it is not yours.")
STATUSES = ["generating", "failed", "not_started", "in_progress", "completed"]


class _AssessmentView(GenericAPIView):
    permission_classes = [IsCandidate]
    filter_backends = []
    pagination_class = None
    queryset = Assessment.objects.none()

    def assessment(self, request, assessment_id):
        found = history.with_attempts(history.mine(request.user)).filter(pk=assessment_id).first()
        if found is None:
            raise NotFound("Assessment not found.")
        return found

    def attempt(self, request, attempt_id):
        found = AssessmentAttempt.objects.filter(pk=attempt_id, assessment__owner=request.user, assessment__deleted_at__isnull=True).first()
        if found is None:
            raise NotFound("Attempt not found.")
        return found


class AssessmentListCreateView(_AssessmentView):
    serializer_class = AssessmentRowSerializer
    pagination_class = StandardPagination
    throttle_scope = "assessment_create"

    def get_throttles(self):
        # Only creating costs model calls; listing is free.
        return [ScopedRateThrottle()] if self.request.method == "POST" else []

    @extend_schema(
        summary="My assessments, newest first",
        parameters=[
            OpenApiParameter("status", str, enum=STATUSES, required=False, description="generating, failed, not_started, in_progress or completed."),
            OpenApiParameter("q", str, required=False, description="Search the title and the job role."),
        ],
        responses={200: AssessmentRowSerializer(many=True), 400: OpenApiResponse(ErrorSerializer, description="Unknown status (code `invalid_filter`).")},
    )
    def get(self, request):
        sittings = AssessmentAttempt.objects.filter(assessment=OuterRef("pk"))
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
        term = (request.query_params.get("q") or "").strip()
        if term:
            queryset = queryset.filter(Q(title__icontains=term) | Q(job_role__icontains=term))
        page = self.paginate_queryset(history.with_attempts(queryset))
        return self.get_paginated_response(AssessmentRowSerializer([history.row(a) for a in page], many=True).data)

    @extend_schema(
        summary="Create an assessment",
        description=(
            "Stores the form and starts writing the questions in the background; the response is the assessment with "
            "`generation_status` `generating`. Poll `GET /candidate/assessments/{id}/` until it is `ready` (or `failed`, with a "
            "reason in `generation_error`). One assessment is written at a time (409 `generation_in_progress`, with the id of the "
            "running one) and the number per 24 hours is limited (429 `daily_limit`, with `resets_at` and `Retry-After`)."
        ),
        request=CreateAssessmentSerializer,
        responses={
            201: AssessmentDetailSerializer, 400: OpenApiResponse(description="Invalid input."),
            409: OpenApiResponse(description="Another assessment is still being written: {detail, code: generation_in_progress, assessment_id}."),
            429: OpenApiResponse(description="Limit reached: {detail, code: daily_limit, resets_at}."),
        },  # fmt: skip
    )
    def post(self, request):
        data = CreateAssessmentSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        try:
            assessment = generation.create(request.user, data.validated_data)
        except generation.GenerationInProgress as exc:
            return Response(
                {"detail": "Another assessment is still being written. Wait for it to finish.", "code": "generation_in_progress", "assessment_id": exc.assessment_id},
                status=http.HTTP_409_CONFLICT,
            )
        except generation.DailyLimitReached as exc:
            wait = max(1, int((exc.resets_at - timezone.now()).total_seconds()))
            return Response(
                {"detail": "You have reached the limit of new assessments for today. Try again later.", "code": "daily_limit", "resets_at": exc.resets_at},
                status=http.HTTP_429_TOO_MANY_REQUESTS, headers={"Retry-After": str(wait)},
            )
        attempts.dispatch_generation(assessment.pk)
        return Response(history.detail(self.assessment(request, assessment.pk)), status=http.HTTP_201_CREATED)


class AssessmentDetailView(_AssessmentView):
    serializer_class = AssessmentDetailSerializer

    @extend_schema(
        summary="One assessment",
        description="The form, the state of the questions and the finished sittings (for comparing results). The questions themselves are only sent inside a sitting.",
        responses={200: AssessmentDetailSerializer, 404: NOT_YOURS},
    )
    def get(self, request, assessment_id):
        return Response(history.detail(self.assessment(request, assessment_id)))

    @extend_schema(
        summary="Delete an assessment",
        description="Removes the questions, every sitting and the text you wrote. An empty record stays so deleting cannot reset the daily limit.",
        responses={204: OpenApiResponse(description="Deleted."), 404: NOT_YOURS},
    )
    def delete(self, request, assessment_id):
        generation.delete(self.assessment(request, assessment_id), request.user)
        return Response(status=http.HTTP_204_NO_CONTENT)


class AssessmentRegenerateView(_AssessmentView):
    serializer_class = AssessmentDetailSerializer

    @extend_schema(
        summary="Write the questions again after a failure",
        request=None,
        responses={
            202: AssessmentDetailSerializer, 404: NOT_YOURS,
            409: OpenApiResponse(ErrorSerializer, description="Not failed (code `not_failed`), or another one is being written (code `generation_in_progress`)."),
        },  # fmt: skip
    )
    def post(self, request, assessment_id):
        assessment = self.assessment(request, assessment_id)
        try:
            queued = generation.retry(assessment)
        except generation.GenerationInProgress:
            raise ApiError("Another assessment is still being written.", "generation_in_progress", 409)
        if not queued:
            raise ApiError("Only an assessment whose questions failed can be written again.", "not_failed", 409)
        attempts.dispatch_generation(assessment.pk)
        return Response(history.detail(self.assessment(request, assessment_id)), status=http.HTTP_202_ACCEPTED)


class AssessmentAttemptsView(_AssessmentView):
    serializer_class = AttemptRowSerializer

    @extend_schema(
        summary="The finished sittings of one assessment, oldest first",
        description="Every sitting with its score and per-skill result, so attempts can be compared.",
        responses={200: AttemptRowSerializer(many=True), 404: NOT_YOURS},
    )
    def get(self, request, assessment_id):
        assessment = self.assessment(request, assessment_id)
        done = AssessmentAttempt.objects.filter(assessment=assessment, status=AttemptStatus.SUBMITTED).order_by("number")
        return Response([history.attempt_row(a, assessment.title) for a in done])

    @extend_schema(
        summary="Start (or resume) a sitting",
        description=(
            "The countdown starts now, not when the questions were written. If a sitting is already open it is returned (200) "
            "so a reload resumes it; a new one is 201. The questions carry no answer key. 409 `assessment_not_ready` until the questions exist."
        ),
        request=None,
        responses={201: AttemptSerializer, 200: AttemptSerializer, 404: NOT_YOURS, 409: OpenApiResponse(ErrorSerializer, description="Questions not ready (code `assessment_not_ready`).")},
    )
    def post(self, request, assessment_id):
        assessment = self.assessment(request, assessment_id)
        attempt, created = attempts.start(assessment)
        attempt = AssessmentAttempt.objects.select_related("assessment").get(pk=attempt.pk)
        return Response(history.attempt_payload(attempt), status=http.HTTP_201_CREATED if created else http.HTTP_200_OK)


class AttemptListView(_AssessmentView):
    serializer_class = AttemptRowSerializer
    pagination_class = StandardPagination

    @extend_schema(
        summary="All my finished sittings, newest first",
        parameters=[OpenApiParameter("assessment", str, required=False, description="Only the sittings of this assessment id.")],
        responses={200: AttemptRowSerializer(many=True), 400: OpenApiResponse(ErrorSerializer, description="Bad assessment id (code `invalid_filter`).")},
    )
    def get(self, request):
        queryset = (
            AssessmentAttempt.objects.filter(assessment__owner=request.user, assessment__deleted_at__isnull=True, status=AttemptStatus.SUBMITTED)
            .select_related("assessment").order_by("-submitted_at", "-id")
        )  # fmt: skip
        value = request.query_params.get("assessment")
        if value:
            try:
                queryset = queryset.filter(assessment_id=serializers.UUIDField().to_internal_value(value))
            except serializers.ValidationError:
                raise ApiError("Not a valid assessment id.", "invalid_filter", 400)
        page = self.paginate_queryset(queryset)
        return self.get_paginated_response(AttemptRowSerializer([history.attempt_row(a) for a in page], many=True).data)


class ProgressView(_AssessmentView):
    serializer_class = AssessmentProgressSerializer

    @extend_schema(
        summary="Performance across all my sittings",
        description="Scores over time, best, latest and average, the trend, and each skill's average and last change (weakest first). Computed in code.",
        responses={200: AssessmentProgressSerializer},
    )
    def get(self, request):
        return Response(history.progress(request.user))


class AttemptDetailView(_AssessmentView):
    serializer_class = AttemptSerializer

    @extend_schema(
        summary="A sitting, for the test screen",
        description=(
            "While open: the questions (without the answer key), the saved picks and the time left. If the time has run out the "
            "sitting is closed and scored first, and this returns `status` `submitted` with no questions: read the report."
        ),
        responses={200: AttemptSerializer, 404: NOT_YOURS},
    )
    def get(self, request, attempt_id):
        attempt = self.attempt(request, attempt_id)
        attempts.settle(attempt.pk)
        attempt = AssessmentAttempt.objects.select_related("assessment").get(pk=attempt.pk)
        return Response(history.attempt_payload(attempt))


class AttemptAnswersView(_AssessmentView):
    serializer_class = SaveAnswersSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "assessment_answers"

    @extend_schema(
        summary="Save picks while taking the test",
        description="Send the changed answers as you go, so a closed tab loses nothing. `selected_index` null clears an answer. 409 `attempt_closed` once the time is up or the sitting was submitted.",
        request=SaveAnswersSerializer,
        responses={
            200: inline_serializer("SavedAnswers", {"saved": serializers.IntegerField(), "remaining_seconds": serializers.IntegerField()}),
            400: OpenApiResponse(description="An answer for a question that is not in this assessment."), 404: NOT_YOURS,
            409: OpenApiResponse(ErrorSerializer, description="The sitting is over (code `attempt_closed`)."),
        },  # fmt: skip
    )
    def put(self, request, attempt_id):
        attempt = self.attempt(request, attempt_id)
        data = SaveAnswersSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        items = [dict(item) for item in data.validated_data["answers"]]
        saved = attempts.save_answers(attempt.pk, items)
        return Response({"saved": len(items), "remaining_seconds": attempts.remaining_seconds(saved, timezone.now())})


class AttemptSubmitView(_AssessmentView):
    serializer_class = ReportSerializer

    @extend_schema(
        summary="Submit the test",
        description=(
            "Scores the sitting and returns the report. Picks sent here are kept if they arrive within a few seconds of the "
            "deadline. Repeating the call returns the same report. After the deadline the sitting is closed as `auto_submitted`."
        ),
        request=SubmitSerializer, responses={200: ReportSerializer, 404: NOT_YOURS},
    )
    def post(self, request, attempt_id):
        attempt = self.attempt(request, attempt_id)
        data = SubmitSerializer(data=request.data or {})
        data.is_valid(raise_exception=True)
        items = [dict(item) for item in data.validated_data.get("answers") or []]
        done = attempts.submit(attempt.pk, items)
        return Response(history.report(done))


class AttemptReportView(_AssessmentView):
    serializer_class = ReportSerializer

    @extend_schema(
        summary="The report of a finished sitting",
        description="Summary, every question with the correct answer and the explanation, per-skill results, strengths and weaknesses, and advice. Only after submission: 409 `attempt_in_progress` before that.",
        responses={200: ReportSerializer, 404: NOT_YOURS, 409: OpenApiResponse(ErrorSerializer, description="Still in progress (code `attempt_in_progress`).")},
    )
    def get(self, request, attempt_id):
        attempt = self.attempt(request, attempt_id)
        attempt = attempts.settle(attempt.pk)
        if attempt.status != AttemptStatus.SUBMITTED:
            raise ApiError("Finish the test to see the report.", "attempt_in_progress", 409)
        return Response(history.report(attempt))


class InsightsRetryView(_AssessmentView):
    serializer_class = ReportSerializer

    @extend_schema(
        summary="Ask for the strengths, weaknesses and advice again",
        request=None,
        responses={
            202: inline_serializer("InsightsQueued", {"insights_status": serializers.ChoiceField(choices=InsightsStatus.choices)}), 404: NOT_YOURS,
            409: OpenApiResponse(ErrorSerializer, description="Nothing to retry (code `not_failed`)."),
        },  # fmt: skip
    )
    def post(self, request, attempt_id):
        attempt = self.attempt(request, attempt_id)
        if not attempts.retry_insights(attempt.pk):
            raise ApiError("The advice did not fail, so there is nothing to retry.", "not_failed", 409)
        return Response({"insights_status": InsightsStatus.GENERATING}, status=http.HTTP_202_ACCEPTED)
