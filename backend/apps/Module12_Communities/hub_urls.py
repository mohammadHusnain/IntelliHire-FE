from django.urls import path

from . import hub_views as v

# Mounted at /api/communities/<community_id>/hub/ : members and the community team share these.
urlpatterns = [
    path("me/", v.MeView.as_view(), name="hub-me"),
    path("posts/", v.PostsView.as_view(), name="hub-posts"),
    path("posts/<uuid:post_id>/", v.PostView.as_view(), name="hub-post"),
    path("posts/<uuid:post_id>/remove/", v.PostRemoveView.as_view(), name="hub-post-remove"),
    path("posts/<uuid:post_id>/pin/", v.PostPinView.as_view(), name="hub-post-pin"),
    path("posts/<uuid:post_id>/lock/", v.PostLockView.as_view(), name="hub-post-lock"),
    path("posts/<uuid:post_id>/reaction/", v.PostReactionView.as_view(), name="hub-post-reaction"),
    path("posts/<uuid:post_id>/comments/", v.CommentsView.as_view(), name="hub-comments"),
    path("comments/<uuid:comment_id>/", v.CommentView.as_view(), name="hub-comment"),
    path("comments/<uuid:comment_id>/remove/", v.CommentRemoveView.as_view(), name="hub-comment-remove"),
    path("comments/<uuid:comment_id>/reaction/", v.CommentReactionView.as_view(), name="hub-comment-reaction"),
    path("chat/", v.ChatView.as_view(), name="hub-chat"),
    path("chat/read/", v.ChatReadView.as_view(), name="hub-chat-read"),
    path("chat/<uuid:message_id>/", v.ChatMessageView.as_view(), name="hub-chat-message"),
    path("chat/<uuid:message_id>/remove/", v.ChatRemoveView.as_view(), name="hub-chat-remove"),
    path("members/", v.MembersView.as_view(), name="hub-members"),
    path("members/<uuid:user_id>/", v.MemberView.as_view(), name="hub-member"),
    path("members/<uuid:user_id>/restrict/", v.MemberRestrictView.as_view(), name="hub-member-restrict"),
    path("members/<uuid:user_id>/unrestrict/", v.MemberUnrestrictView.as_view(), name="hub-member-unrestrict"),
    path("reports/", v.ReportsView.as_view(), name="hub-reports"),
]
