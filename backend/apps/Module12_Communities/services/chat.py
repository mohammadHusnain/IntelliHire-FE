"""The group chat of a community (one room each). Sending goes through the REST API; the WebSocket only delivers what is sent."""
from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import NotFound

from apps.common.errors import ApiError
from apps.Module5_Foundation.events import log_event
from apps.Module5_Foundation.notifications import notify

from ..models import ChatMessage, ChatReadState, ContentStatus
from . import flags, live, mentions, shape

MAX_PAGE = 100
UNREAD_CAP = 100


def _visible(community):
    return ChatMessage.objects.filter(community=community, status=ContentStatus.VISIBLE).select_related("sender__candidate_profile", "reply_to__sender")


def row(message, community, request=None):
    return shape.chat_row(message, community, request, reply=shape.reply_preview(message.reply_to, community, request))


def send(actor, body, reply_to_id=None, mention_ids=None):
    actor.ensure_can_write()
    body = (body or "").strip()
    if not body:
        raise serializers.ValidationError({"body": ["Write a message."]})
    reply = None
    if reply_to_id:
        reply = ChatMessage.objects.filter(pk=reply_to_id, community=actor.community, status=ContentStatus.VISIBLE).first()
        if reply is None:
            raise NotFound("Message not found.")
    people = mentions.resolve(actor.community, mention_ids)
    with transaction.atomic():
        message = ChatMessage.objects.create(community=actor.community, sender=actor.user, body=body, mentions=people, reply_to=reply)
        ChatReadState.objects.update_or_create(community=actor.community, user=actor.user, defaults={"last_read_at": message.created_at})
        mentions.notify_mentions(actor.community, actor.user, people, f"{actor.community.name} chat", body, tab="chat")
        message = _visible(actor.community).get(pk=message.pk)
        live.publish(live.community_group(actor.community.pk), "chat.message", {"community_id": actor.community.pk, "message": row(message, actor.community)})
    return message


def history(actor, before=None, limit=None, q=""):
    """Messages oldest to newest. `before` is a message id: the page that ends just before it."""
    limit = min(max(int(limit or settings.COMMUNITY_CHAT_PAGE), 1), MAX_PAGE)
    rows = _visible(actor.community)
    q = (q or "").strip()
    if q:
        rows = rows.filter(Q(body__icontains=q) | Q(sender__full_name__icontains=q))
    if before:
        anchor = ChatMessage.objects.filter(pk=before, community=actor.community).first()
        if anchor is None:
            raise NotFound("Message not found.")
        rows = rows.filter(Q(created_at__lt=anchor.created_at) | Q(created_at=anchor.created_at, pk__lt=anchor.pk))
    page = list(rows.order_by("-created_at", "-id")[: limit + 1])
    has_more = len(page) > limit
    return list(reversed(page[:limit])), has_more


def find(actor, message_id):
    message = ChatMessage.objects.select_related("sender").filter(pk=message_id, community=actor.community, status=ContentStatus.VISIBLE).first()
    if message is None:
        raise NotFound("Message not found.")
    return message


def _take_down(message, by, reason, community):
    ChatMessage.objects.filter(pk=message.pk).update(status=ContentStatus.REMOVED, removed_by=by, removed_reason=reason[:500], removed_at=timezone.now())
    live.publish(live.community_group(community.pk), "chat.removed", {"community_id": community.pk, "message_id": message.pk})


def delete_own(actor, message):
    if message.sender_id != actor.user.pk:
        raise ApiError("You can only delete your own messages.", "not_author", 403)
    with transaction.atomic():
        _take_down(message, actor.user, "Deleted by the sender.", actor.community)
        flags.close_for("community_message", message.pk, actor.user, "The sender deleted it.", "removed_message")


def remove(actor, message, reason):
    actor.ensure_team()
    with transaction.atomic():
        _take_down(message, actor.user, reason, actor.community)
        flags.close_for("community_message", message.pk, actor.user, f"Removed by the community team: {reason}", "removed_message")
        if message.sender_id and message.sender_id != actor.user.pk:
            notify(message.sender, "community_content_removed", f"A moderator removed your chat message in {actor.community.name}", reason[:500], link=mentions.hub_link(actor.community, team=False, tab="chat"), payload={"community_id": str(actor.community.pk)})
        log_event("community.message_removed", actor=actor.user, company=actor.community.company_id, target=message, summary="Community chat message removed")


def mark_read(actor):
    now = timezone.now()
    ChatReadState.objects.update_or_create(community=actor.community, user=actor.user, defaults={"last_read_at": now})
    return now


def unread(actor):
    """Messages from other people since I last looked (a new member starts from when they joined). Capped, for a badge."""
    state = ChatReadState.objects.filter(community=actor.community, user=actor.user).first()
    since = state.last_read_at if state else (actor.membership.joined_at if actor.membership else actor.community.created_at)
    return min(_visible(actor.community).filter(created_at__gt=since).exclude(sender=actor.user).count(), UNREAD_CAP)
