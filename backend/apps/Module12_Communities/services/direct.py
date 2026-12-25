"""Direct messages between two members. Two people can write to each other only while they share a community, neither has blocked
the other and both accounts are active. A conversation is private to its two people: the community team cannot read it.
(Restrictions from a community's team do not reach into direct messages; blocking someone is the member's own control.)"""
from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import NotFound

from apps.common.choices import CompanyStatus, UserRole, UserStatus
from apps.common.errors import ApiError
from apps.Module1_Authentication.models import User
from apps.Module5_Foundation.models import Notification

from ..models import Community, CommunityStatus, DirectMessage, DirectThread, MemberBlock
from . import live, mentions, shape

MAX_PAGE = 100


def share_a_community(a, b):
    """A visible community that both are active members of."""
    return (
        Community.objects.filter(memberships__user=a, memberships__status="active")
        .filter(memberships__user=b, memberships__status="active")
        .exclude(status=CommunityStatus.REMOVED)
        .filter(company__status=CompanyStatus.APPROVED)
        .exists()
    )


def is_blocked(a, b):
    return MemberBlock.objects.filter(Q(blocker=a, blocked=b) | Q(blocker=b, blocked=a)).exists()


def can_message(sender, other):
    if sender.pk == other.pk or other.role != UserRole.CANDIDATE or other.status != UserStatus.ACTIVE:
        return False
    return share_a_community(sender, other) and not is_blocked(sender, other)


def _pair(a, b):
    low, high = sorted([a.pk, b.pk])
    return low, high


def _thread_of(user, thread_id):
    thread = DirectThread.objects.select_related("user_low__candidate_profile", "user_high__candidate_profile").filter(pk=thread_id).filter(Q(user_low=user) | Q(user_high=user)).first()
    if thread is None:
        raise NotFound("Conversation not found.")
    return thread


def other_of(thread, user):
    return thread.user_high if thread.user_low_id == user.pk else thread.user_low


def start(sender, other_id, body, request=None):
    """Open (or reuse) the thread with someone and send the first message."""
    other = User.objects.select_related("candidate_profile").filter(pk=other_id).first()
    if other is None or other.role != UserRole.CANDIDATE or other.status != UserStatus.ACTIVE or not share_a_community(sender, other):
        raise NotFound("Member not found.")
    if sender.pk == other.pk:
        raise ApiError("You cannot message yourself.", "invalid_recipient", 400)
    low, high = _pair(sender, other)
    try:
        with transaction.atomic():
            thread, _ = DirectThread.objects.get_or_create(user_low_id=low, user_high_id=high)
    except IntegrityError:
        thread = DirectThread.objects.get(user_low_id=low, user_high_id=high)
    thread = _thread_of(sender, thread.pk)
    return thread, send(sender, thread, body, request)


def send(sender, thread, body, request=None):
    body = (body or "").strip()
    if not body:
        raise serializers.ValidationError({"body": ["Write a message."]})
    other = other_of(thread, sender)
    if is_blocked(sender, other):
        raise ApiError("You cannot message this person.", "blocked", 403)
    if not can_message(sender, other):
        raise ApiError("You can only message people who share a community with you.", "no_shared_community", 403)
    with transaction.atomic():
        message = DirectMessage.objects.create(thread=thread, sender=sender, body=body)
        DirectThread.objects.filter(pk=thread.pk).update(last_message_at=message.created_at)
        _notify_recipient(sender, other, thread, body)
        data = message_row(message)
        for user in (sender, other):
            live.publish(live.user_group(user.pk), "dm.message", {"thread_id": thread.pk, "message": data})
    return message


def _notify_recipient(sender, other, thread, body):
    """One notice per unread stretch: while the last one is still unread, more messages do not pile up."""
    if Notification.objects.filter(user=other, kind="community_message", read_at__isnull=True, payload__thread_id=str(thread.pk)).exists():
        return
    if other.pk not in mentions.notice_ids([other.pk]):
        return
    from apps.Module5_Foundation.notifications import notify

    notify(other, "community_message", f"New message from {sender.full_name}", body[:200], link=f"/candidate/community-messages?thread={thread.pk}", payload={"thread_id": str(thread.pk), "from": str(sender.pk)})


def message_row(message):
    return {"id": message.pk, "thread_id": message.thread_id, "sender_id": message.sender_id, "body": message.body, "created_at": message.created_at, "read_at": message.read_at}


def history(user, thread_id, before=None, limit=None):
    thread = _thread_of(user, thread_id)
    limit = min(max(int(limit or settings.COMMUNITY_CHAT_PAGE), 1), MAX_PAGE)
    rows = DirectMessage.objects.filter(thread=thread)
    if before:
        anchor = DirectMessage.objects.filter(pk=before, thread=thread).first()
        if anchor is None:
            raise NotFound("Message not found.")
        rows = rows.filter(Q(created_at__lt=anchor.created_at) | Q(created_at=anchor.created_at, pk__lt=anchor.pk))
    page = list(rows.order_by("-created_at", "-id")[: limit + 1])
    return thread, list(reversed(page[:limit])), len(page) > limit


def mark_read(user, thread_id):
    thread = _thread_of(user, thread_id)
    now = timezone.now()
    updated = DirectMessage.objects.filter(thread=thread, read_at__isnull=True).exclude(sender=user).update(read_at=now)
    Notification.objects.filter(user=user, kind="community_message", read_at__isnull=True, payload__thread_id=str(thread.pk)).update(read_at=now)
    return updated


def threads(user, request=None):
    rows = (
        DirectThread.objects.filter(Q(user_low=user) | Q(user_high=user), last_message_at__isnull=False)
        .select_related("user_low__candidate_profile", "user_high__candidate_profile")
        .annotate(unread=Count("messages", filter=Q(messages__read_at__isnull=True) & ~Q(messages__sender=user)))
        .order_by("-last_message_at", "-id")
    )
    return rows


def thread_rows(user, rows, request=None):
    rows = list(rows)
    last = {}
    for m in DirectMessage.objects.filter(thread__in=rows).order_by("thread_id", "-created_at", "-id").distinct("thread_id"):
        last[m.thread_id] = m
    result = []
    for t in rows:
        other = other_of(t, user)
        community = None
        face = shape.person(other, community, request) if other.role == UserRole.CANDIDATE else {"id": other.pk, "full_name": other.full_name}
        m = last.get(t.pk)
        result.append({
            "id": t.pk, "other": face, "unread": getattr(t, "unread", 0), "last_message_at": t.last_message_at,
            "last_message": {"body": m.body[:140], "sender_id": m.sender_id, "created_at": m.created_at} if m else None,
            "can_message": can_message(user, other),
        })  # fmt: skip
    return result


def unread_total(user):
    return DirectMessage.objects.filter(Q(thread__user_low=user) | Q(thread__user_high=user), read_at__isnull=True).exclude(sender=user).count()


# --- Blocking --------------------------------------------------------------------------------------------------
def block(user, other_id):
    other = User.objects.select_related("candidate_profile").filter(pk=other_id, role=UserRole.CANDIDATE).first()
    if other is None or other.pk == user.pk:
        raise NotFound("Member not found.")
    MemberBlock.objects.get_or_create(blocker=user, blocked=other)
    return other


def unblock(user, other_id):
    MemberBlock.objects.filter(blocker=user, blocked_id=other_id).delete()


def blocked_by(user):
    return MemberBlock.objects.filter(blocker=user).select_related("blocked__candidate_profile").order_by("-created_at")
