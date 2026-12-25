"""Direct messages and blocking between community members (candidates only). Someone else's conversation is 404."""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status as http
from rest_framework.exceptions import NotFound
from rest_framework.generics import GenericAPIView
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from apps.common.pagination import StandardPagination
from apps.common.permissions import IsCandidate

from . import hub_serializers as s
from .models import DirectThread
from .services import direct, shape

OBJECT = OpenApiTypes.OBJECT


class _Dm(GenericAPIView):
    permission_classes = [IsCandidate]
    filter_backends = []
    pagination_class = None
    queryset = DirectThread.objects.none()
    serializer_class = s.DirectSendSerializer
    throttle_scope = None

    def get_throttles(self):
        if self.throttle_scope and self.request.method == "POST":
            return [ScopedRateThrottle()]
        return []

    def valid(self, serializer_class):
        data = serializer_class(data=self.request.data)
        data.is_valid(raise_exception=True)
        return data.validated_data


class ThreadsView(_Dm):
    pagination_class = StandardPagination
    serializer_class = s.DirectStartSerializer
    throttle_scope = "community_dm"

    @extend_schema(summary="My conversations, latest first, with unread counts", responses={200: OBJECT})
    def get(self, request):
        page = self.paginate_queryset(direct.threads(request.user))
        return self.get_paginated_response(direct.thread_rows(request.user, page, request))

    @extend_schema(
        summary="Message a member (opens the conversation if it is new)",
        description="Only people who share a community with you, and who have not blocked you (and whom you have not blocked). Unknown or unrelated people are 404.",
        request=s.DirectStartSerializer, responses={201: OBJECT},
    )  # fmt: skip
    def post(self, request):
        data = self.valid(s.DirectStartSerializer)
        thread, message = direct.start(request.user, data["user_id"], data["body"], request)
        return Response({"thread_id": thread.pk, "message": direct.message_row(message)}, status=http.HTTP_201_CREATED)


class UnreadView(_Dm):
    @extend_schema(summary="How many direct messages are waiting for me", responses={200: OBJECT})
    def get(self, request):
        return Response({"unread": direct.unread_total(request.user)})


class ThreadMessagesView(_Dm):
    throttle_scope = "community_dm"

    @extend_schema(
        summary="Messages of a conversation, oldest to newest within the page", description="`before` is a message id: the page that ends just before it.",
        parameters=[OpenApiParameter("before", str, required=False), OpenApiParameter("limit", int, required=False)], responses={200: OBJECT},
    )  # fmt: skip
    def get(self, request, thread_id):
        p = request.query_params
        try:
            limit = int(p["limit"]) if p.get("limit") else None
            thread, rows, more = direct.history(request.user, thread_id, p.get("before") or None, limit)
        except (ValueError, TypeError):
            raise NotFound("Message not found.") from None
        other = direct.other_of(thread, request.user)
        return Response({
            "results": [direct.message_row(m) for m in rows], "has_more": more, "other": shape.person(other, None, request), "can_message": direct.can_message(request.user, other),
        })  # fmt: skip

    @extend_schema(summary="Send a message in a conversation", request=s.DirectSendSerializer, responses={201: OBJECT})
    def post(self, request, thread_id):
        thread = direct._thread_of(request.user, thread_id)
        message = direct.send(request.user, thread, self.valid(s.DirectSendSerializer)["body"], request)
        return Response(direct.message_row(message), status=http.HTTP_201_CREATED)


class ThreadReadView(_Dm):
    @extend_schema(summary="Mark a conversation as read", request=None, responses={200: OBJECT})
    def post(self, request, thread_id):
        return Response({"read": direct.mark_read(request.user, thread_id)})


class BlocksView(_Dm):
    serializer_class = s.BlockSerializer

    @extend_schema(summary="People I have blocked", responses={200: OBJECT})
    def get(self, request):
        return Response([shape.person(b.blocked, None, request) for b in direct.blocked_by(request.user)])

    @extend_schema(summary="Block a member: neither of you can message the other", request=s.BlockSerializer, responses={201: OBJECT})
    def post(self, request):
        other = direct.block(request.user, self.valid(s.BlockSerializer)["user_id"])
        return Response(shape.person(other, None, request), status=http.HTTP_201_CREATED)


class BlockView(_Dm):
    @extend_schema(summary="Unblock someone", responses={204: None})
    def delete(self, request, user_id):
        direct.unblock(request.user, user_id)
        return Response(status=http.HTTP_204_NO_CONTENT)
