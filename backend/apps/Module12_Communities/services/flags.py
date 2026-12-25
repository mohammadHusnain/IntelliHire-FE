"""Reports about community content. They are ordinary moderation flags (Module 13), so platform admins see them in their queue; the
community team sees the ones about its own community and acts on the content directly. Removing reported content closes its flags."""
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import NotFound

from apps.common.errors import ApiError
from apps.Module13_PlatformAdmin.models import FlagAction, FlagSource, FlagStatus, FlagTarget, ModerationFlag
from apps.Module13_PlatformAdmin.services import moderation as platform_moderation

from ..models import ChatMessage, CommunityPost, ContentStatus, PostComment, PostStatus
from . import mentions

REPORTABLE = {"post": FlagTarget.POST, "comment": FlagTarget.COMMENT, "message": FlagTarget.MESSAGE}
OPEN = [FlagStatus.OPEN, FlagStatus.REVIEWING]


def close_for(target_type, target_id, by, note, action):
    """The content was removed (by its author or the team): the open reports about it are settled."""
    ModerationFlag.objects.filter(target_type=target_type, target_id=target_id, status__in=OPEN).update(
        status=FlagStatus.ACTIONED, resolution_note=note[:1000], action_taken=FlagAction(action).value, resolved_by=by, resolved_at=timezone.now()
    )


def _find(actor, kind, target_id):
    """The reported object if it is live content of this actor's community; NotFound otherwise."""
    community = actor.community
    if kind == "post":
        found = CommunityPost.objects.filter(pk=target_id, community=community, status=PostStatus.PUBLISHED).first()
        return found, found.author_id if found else None
    if kind == "comment":
        found = PostComment.objects.filter(pk=target_id, post__community=community, post__status=PostStatus.PUBLISHED, status=ContentStatus.VISIBLE).first()
        return found, found.author_id if found else None
    found = ChatMessage.objects.filter(pk=target_id, community=community, status=ContentStatus.VISIBLE).first()
    return found, found.sender_id if found else None


def report(actor, kind, target_id, reason):
    """A member (or the team) reports a post, comment or chat message. The same person reporting the same thing twice in a day gets the first flag back."""
    reason = (reason or "").strip()
    if not reason:
        raise serializers.ValidationError({"reason": ["Say what is wrong."]})
    if kind not in REPORTABLE:
        raise serializers.ValidationError({"target_type": ["Choose post, comment or message."]})
    found, owner_id = _find(actor, kind, target_id)
    if found is None:
        raise NotFound("Not found.")
    if owner_id == actor.user.pk:
        raise ApiError("You cannot report your own content. Delete it instead.", "own_content", 400)
    flag, created = platform_moderation.raise_flag(target_type=REPORTABLE[kind], target_id=target_id, reason=reason, source=FlagSource.REPORTED, reported_by=actor.user)
    if created:
        mentions.notify_people(
            actor.community, [uid for uid in _team(actor) if uid != actor.user.pk], "community_report", f"Something was reported in {actor.community.name}", reason[:200], tab="reports",
            payload={"flag_id": str(flag.pk)},
        )  # fmt: skip
    return flag, created


def _team(actor):
    from . import core

    return core.staff_of(actor.community)


def for_community(actor, status=None):
    """The reports about this community's posts, comments and chat messages (team only). The reporter's identity is never shown."""
    actor.ensure_team()
    c = actor.community
    condition = (
        Q(target_type=FlagTarget.POST, target_id__in=CommunityPost.objects.filter(community=c).values("pk"))
        | Q(target_type=FlagTarget.COMMENT, target_id__in=PostComment.objects.filter(post__community=c).values("pk"))
        | Q(target_type=FlagTarget.MESSAGE, target_id__in=ChatMessage.objects.filter(community=c).values("pk"))
    )
    rows = ModerationFlag.objects.filter(condition).exclude(source=FlagSource.SYSTEM)
    rows = rows.filter(status=status) if status else rows.filter(status__in=OPEN)
    return rows.order_by("-created_at", "-id")


def preview(flag):
    """A short, safe description of what was reported, for the team's list."""
    if flag.target_type == FlagTarget.MESSAGE:
        found = ChatMessage.objects.select_related("sender").filter(pk=flag.target_id).first()
        author = found.sender if found else None
    else:
        model = CommunityPost if flag.target_type == FlagTarget.POST else PostComment
        found = model.objects.select_related("author").filter(pk=flag.target_id).first()
        author = found.author if found else None
    if found is None:
        return {"exists": False, "text": "", "author": "", "removed": True}
    text = getattr(found, "title", "") or found.body
    return {"exists": True, "text": " ".join(text.split())[:200], "author": author.full_name if author else "Former member", "removed": found.status in ("removed", "archived")}
