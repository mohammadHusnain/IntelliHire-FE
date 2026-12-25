"""The community hub API (Community 2.0): feed, comments, reactions, group chat, members, moderation and reports. One set of
endpoints for both kinds of participant: members (candidates) and the community team (the owning company's admins and HR
managers). Anyone else gets 404. Thin views: find the actor, call a service, shape the answer."""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status as http
from rest_framework.exceptions import NotFound
from rest_framework.generics import GenericAPIView
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from apps.common.choices import UserRole
from apps.common.pagination import StandardPagination
from apps.common.permissions import DENIED_MESSAGE, IsCompanyUser
from apps.Module13_PlatformAdmin.models import FlagTarget

from . import hub_serializers as s
from .models import CommunityPost, PostComment
from .services import chat, content, directory, flags
from .services import shape
from .services.actors import actor_for

OBJECT = OpenApiTypes.OBJECT
WRITE_METHODS = ("POST", "PUT", "PATCH", "DELETE")


class IsCommunityParticipant(BasePermission):
    """A candidate, or a company admin / HR user with an active seat in an approved company. Platform admins have no place here."""

    message = DENIED_MESSAGE

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        if user.role == UserRole.CANDIDATE:
            return True
        return IsCompanyUser().has_permission(request, view)


class _Hub(GenericAPIView):
    permission_classes = [IsCommunityParticipant]
    filter_backends = []
    pagination_class = None
    queryset = CommunityPost.objects.none()
    serializer_class = s.HubReasonSerializer
    throttle_scope = None

    def get_throttles(self):
        if self.throttle_scope and self.request.method in WRITE_METHODS:
            return [ScopedRateThrottle()]
        return []

    @property
    def actor(self):
        if not hasattr(self, "_actor"):
            self._actor = actor_for(self.request.user, self.kwargs["community_id"])
        return self._actor

    def valid(self, serializer_class, **context):
        data = serializer_class(data=self.request.data, context={"community": self.actor.community, **context})
        data.is_valid(raise_exception=True)
        return data.validated_data

    def post_row(self, post):
        return shape.post_rows(self.actor, [post], self.request)[0]


# --- Me --------------------------------------------------------------------------------------------------------
class MeView(_Hub):
    serializer_class = s.HubMeUpdateSerializer

    @extend_schema(summary="My standing in this community: role, what I can post, restrictions, unread chat", responses={200: OBJECT})
    def get(self, request, community_id):
        return Response(directory.me(self.actor))

    @extend_schema(summary="Show or hide myself in the member directory (members only)", request=s.HubMeUpdateSerializer, responses={200: OBJECT})
    def patch(self, request, community_id):
        directory.set_directory_visibility(self.actor, self.valid(s.HubMeUpdateSerializer)["show_in_directory"])
        return Response(directory.me(self.actor))


# --- Posts -----------------------------------------------------------------------------------------------------
class PostsView(_Hub):
    pagination_class = StandardPagination
    serializer_class = s.PostCreateSerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    throttle_scope = "community_post"

    @extend_schema(
        summary="The feed: pinned posts first, then newest or most talked about",
        parameters=[
            OpenApiParameter("q", str, required=False, description="Search title, text and author name."),
            OpenApiParameter("kind", str, required=False, description="One or more post kinds, comma separated."),
            OpenApiParameter("author", str, required=False, description="A user id, or `me`."),
            OpenApiParameter("pinned", bool, required=False), OpenApiParameter("official", bool, required=False, description="true: jobs, internships, events and announcements; false: member posts."),
            OpenApiParameter("unanswered", bool, required=False, description="Questions nobody has answered yet."),
            OpenApiParameter("sort", str, enum=["recent", "popular"], required=False),
        ],
        responses={200: OBJECT},
    )  # fmt: skip
    def get(self, request, community_id):
        page = self.paginate_queryset(content.feed(self.actor, request.query_params))
        return self.get_paginated_response(shape.post_rows(self.actor, page, request))

    @extend_schema(
        summary="Create a post",
        description="Members: text, question, resource or image. The community team can also post job, internship, event and announcement (members get 403 `official_only`). An image post is sent as multipart/form-data.",
        request=s.PostCreateSerializer, responses={201: OBJECT},
    )  # fmt: skip
    def post(self, request, community_id):
        data = self.valid(s.PostCreateSerializer)
        return Response(self.post_row(content.create_post(self.actor, data)), status=http.HTTP_201_CREATED)


class _OnePost(_Hub):
    def found(self, post_id):
        return content.find_post(self.actor, post_id)


class PostView(_OnePost):
    serializer_class = s.PostEditSerializer
    throttle_scope = "community_post"

    @extend_schema(summary="One post", operation_id="communities_hub_post_detail", responses={200: OBJECT})
    def get(self, request, community_id, post_id):
        return Response(self.post_row(self.found(post_id)))

    @extend_schema(summary="Edit my own post (title, text, link, mentions)", request=s.PostEditSerializer, responses={200: OBJECT})
    def patch(self, request, community_id, post_id):
        post = self.found(post_id)
        return Response(self.post_row(content.edit_post(self.actor, post, self.valid(s.PostEditSerializer))))

    @extend_schema(summary="Delete my own post", responses={204: None})
    def delete(self, request, community_id, post_id):
        content.delete_post(self.actor, self.found(post_id))
        return Response(status=http.HTTP_204_NO_CONTENT)


class PostRemoveView(_OnePost):
    serializer_class = s.HubReasonSerializer

    @extend_schema(summary="Remove a post (team): the author is told why", request=s.HubReasonSerializer, responses={204: None})
    def post(self, request, community_id, post_id):
        content.remove_post(self.actor, self.found(post_id), self.valid(s.HubReasonSerializer)["reason"])
        return Response(status=http.HTTP_204_NO_CONTENT)


class PostPinView(_OnePost):
    serializer_class = s.PinSerializer

    @extend_schema(summary="Pin or unpin a post (team; at most COMMUNITY_MAX_PINNED pinned posts)", request=s.PinSerializer, responses={200: OBJECT})
    def post(self, request, community_id, post_id):
        post = content.set_pinned(self.actor, self.found(post_id), self.valid(s.PinSerializer)["pinned"])
        return Response(self.post_row(post))


class PostLockView(_OnePost):
    serializer_class = s.LockSerializer

    @extend_schema(summary="Close or reopen the comments of a post (team)", request=s.LockSerializer, responses={200: OBJECT})
    def post(self, request, community_id, post_id):
        post = content.set_comments_locked(self.actor, self.found(post_id), self.valid(s.LockSerializer)["locked"])
        return Response(self.post_row(post))


# --- Comments --------------------------------------------------------------------------------------------------
class CommentsView(_OnePost):
    pagination_class = StandardPagination
    serializer_class = s.CommentSerializer
    throttle_scope = "community_comment"

    @extend_schema(summary="The comments of a post, oldest first, each with its replies", responses={200: OBJECT})
    def get(self, request, community_id, post_id):
        page = self.paginate_queryset(content.thread_queryset(self.found(post_id)))
        return self.get_paginated_response(content.thread_rows(self.actor, page, request))

    @extend_schema(summary="Comment on a post, or reply to a comment (`parent_id`)", request=s.CommentSerializer, responses={201: OBJECT})
    def post(self, request, community_id, post_id):
        post = self.found(post_id)
        comment = content.create_comment(self.actor, post, self.valid(s.CommentSerializer))
        comment = PostComment.objects.select_related("author__candidate_profile", "reply_to").get(pk=comment.pk)
        counts, mine = shape.reaction_maps("comment_id", [comment.pk], request.user)
        return Response(shape.comment_row(comment, self.actor, request, counts, mine), status=http.HTTP_201_CREATED)


class _OneComment(_Hub):
    def found(self, comment_id):
        return content.find_comment(self.actor, comment_id)

    def row(self, comment):
        counts, mine = shape.reaction_maps("comment_id", [comment.pk], self.request.user)
        return shape.comment_row(comment, self.actor, self.request, counts, mine)


class CommentView(_OneComment):
    serializer_class = s.CommentEditSerializer
    throttle_scope = "community_comment"

    @extend_schema(summary="Edit my own comment", request=s.CommentEditSerializer, responses={200: OBJECT})
    def patch(self, request, community_id, comment_id):
        data = self.valid(s.CommentEditSerializer)
        return Response(self.row(content.edit_comment(self.actor, self.found(comment_id), data["body"], data.get("mentions"))))

    @extend_schema(summary="Delete my own comment", responses={204: None})
    def delete(self, request, community_id, comment_id):
        content.delete_comment(self.actor, self.found(comment_id))
        return Response(status=http.HTTP_204_NO_CONTENT)


class CommentRemoveView(_OneComment):
    @extend_schema(summary="Remove a comment (team): the author is told why", request=s.HubReasonSerializer, responses={204: None})
    def post(self, request, community_id, comment_id):
        content.remove_comment(self.actor, self.found(comment_id), self.valid(s.HubReasonSerializer)["reason"])
        return Response(status=http.HTTP_204_NO_CONTENT)


# --- Reactions -------------------------------------------------------------------------------------------------
class _ReactionBase(_Hub):
    throttle_scope = "community_react"
    serializer_class = s.ReactionSerializer

    def target(self):
        raise NotImplementedError

    def put(self, request, **kwargs):
        return Response(content.react(self.actor, self.target(), self.valid(s.ReactionSerializer)["kind"]))

    def delete(self, request, **kwargs):
        return Response(content.unreact(self.actor, self.target()))

    def get(self, request, **kwargs):
        rows = content.reactors(self.target())
        return Response([{"user": shape.person(r.user, self.actor.community, request), "kind": r.kind, "created_at": r.created_at} for r in rows[:200]])


class PostReactionView(_ReactionBase):
    def target(self):
        return content.find_post(self.actor, self.kwargs["post_id"])

    @extend_schema(summary="React to a post (a second reaction replaces the first)", request=s.ReactionSerializer, responses={200: OBJECT})
    def put(self, request, community_id, post_id):
        return super().put(request)

    @extend_schema(summary="Take my reaction back", responses={200: OBJECT})
    def delete(self, request, community_id, post_id):
        return super().delete(request)

    @extend_schema(summary="Who reacted to a post, newest first (up to 200)", responses={200: OBJECT})
    def get(self, request, community_id, post_id):
        return super().get(request)


class CommentReactionView(_ReactionBase):
    def target(self):
        return content.find_comment(self.actor, self.kwargs["comment_id"])

    @extend_schema(summary="React to a comment", request=s.ReactionSerializer, responses={200: OBJECT})
    def put(self, request, community_id, comment_id):
        return super().put(request)

    @extend_schema(summary="Take my reaction back", responses={200: OBJECT})
    def delete(self, request, community_id, comment_id):
        return super().delete(request)

    @extend_schema(summary="Who reacted to a comment, newest first (up to 200)", responses={200: OBJECT})
    def get(self, request, community_id, comment_id):
        return super().get(request)


# --- Group chat ------------------------------------------------------------------------------------------------
class ChatView(_Hub):
    serializer_class = s.ChatSendSerializer
    throttle_scope = "community_chat"

    @extend_schema(
        summary="The chat, oldest to newest within the page", description="`before` is a message id: the page that ends just before it. `has_more` says whether older messages exist.",
        parameters=[OpenApiParameter("before", str, required=False), OpenApiParameter("limit", int, required=False), OpenApiParameter("q", str, required=False)], responses={200: OBJECT},
    )  # fmt: skip
    def get(self, request, community_id):
        p = request.query_params
        try:
            limit = int(p["limit"]) if p.get("limit") else None
            messages, more = chat.history(self.actor, p.get("before") or None, limit, p.get("q", ""))
        except (ValueError, TypeError):
            raise NotFound("Message not found.") from None
        return Response({"results": [chat.row(m, self.actor.community, request) for m in messages], "has_more": more})

    @extend_schema(summary="Send a message to the chat", request=s.ChatSendSerializer, responses={201: OBJECT})
    def post(self, request, community_id):
        data = self.valid(s.ChatSendSerializer)
        message = chat.send(self.actor, data["body"], data.get("reply_to"), data.get("mentions"))
        return Response(chat.row(message, self.actor.community, request), status=http.HTTP_201_CREATED)


class ChatReadView(_Hub):
    @extend_schema(summary="Mark the chat as read up to now", request=None, responses={200: OBJECT})
    def post(self, request, community_id):
        return Response({"read_at": chat.mark_read(self.actor), "unread_chat": 0})


class ChatMessageView(_Hub):
    @extend_schema(summary="Delete my own chat message", responses={204: None})
    def delete(self, request, community_id, message_id):
        chat.delete_own(self.actor, chat.find(self.actor, message_id))
        return Response(status=http.HTTP_204_NO_CONTENT)


class ChatRemoveView(_Hub):
    @extend_schema(summary="Remove a chat message (team): the sender is told why", request=s.HubReasonSerializer, responses={204: None})
    def post(self, request, community_id, message_id):
        chat.remove(self.actor, chat.find(self.actor, message_id), self.valid(s.HubReasonSerializer)["reason"])
        return Response(status=http.HTTP_204_NO_CONTENT)


# --- Members ---------------------------------------------------------------------------------------------------
class MembersView(_Hub):
    pagination_class = StandardPagination

    @extend_schema(summary="The member directory: the team first, then members who have not hidden themselves", parameters=[OpenApiParameter("q", str, required=False)], responses={200: OBJECT})
    def get(self, request, community_id):
        page = self.paginate_queryset(directory.directory(self.actor, request.query_params.get("q", ""), request))
        return self.get_paginated_response(page)


class MemberView(_Hub):
    @extend_schema(summary="One person's profile in this community (no contact details)", operation_id="communities_hub_member_detail", responses={200: OBJECT})
    def get(self, request, community_id, user_id):
        return Response(directory.profile(self.actor, user_id, request))


class MemberRestrictView(_Hub):
    serializer_class = s.RestrictSerializer

    @extend_schema(summary="Restrict a member (team): they can read but not post, comment or chat", request=s.RestrictSerializer, responses={200: OBJECT})
    def post(self, request, community_id, user_id):
        data = self.valid(s.RestrictSerializer)
        directory.restrict(self.actor, user_id, data["reason"], data.get("days"))
        return Response(directory.profile(self.actor, user_id, request))


class MemberUnrestrictView(_Hub):
    @extend_schema(summary="Lift a member's restriction (team)", request=None, responses={200: OBJECT})
    def post(self, request, community_id, user_id):
        directory.unrestrict(self.actor, user_id)
        return Response(directory.profile(self.actor, user_id, request))


# --- Reports ---------------------------------------------------------------------------------------------------
class ReportsView(_Hub):
    pagination_class = StandardPagination
    serializer_class = s.ReportSerializer
    throttle_scope = "community_report"

    @extend_schema(
        summary="Reports about this community's content (team)", parameters=[OpenApiParameter("status", str, enum=["open", "reviewing", "dismissed", "actioned"], required=False)],
        responses={200: OBJECT},
    )  # fmt: skip
    def get(self, request, community_id):
        page = self.paginate_queryset(flags.for_community(self.actor, request.query_params.get("status") or None))
        names = {FlagTarget.POST: "post", FlagTarget.COMMENT: "comment", FlagTarget.MESSAGE: "message"}
        return self.get_paginated_response([
            {"id": f.pk, "target_type": names[f.target_type], "target_id": f.target_id, "reason": f.reason, "status": f.status, "created_at": f.created_at, "preview": flags.preview(f)}
            for f in page
        ])  # fmt: skip

    @extend_schema(
        summary="Report a post, comment or chat message", description="It goes to the platform admins' queue and to the community team. Reporting the same thing again within a day returns the first report (200). You cannot report your own content.",
        request=s.ReportSerializer, responses={201: OBJECT, 200: OBJECT},
    )  # fmt: skip
    def post(self, request, community_id):
        data = self.valid(s.ReportSerializer)
        flag, created = flags.report(self.actor, data["target_type"], data["target_id"], data["reason"])
        return Response({"id": flag.pk, "status": flag.status}, status=http.HTTP_201_CREATED if created else http.HTTP_200_OK)
