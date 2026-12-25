"""Who is in a community: the member directory, a member's profile, a member's own settings, and the team's power to restrict
someone. A member sees names, headlines, pictures, skills and schools of other members, never an email, a phone number or a CV."""
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import NotFound

from apps.common.choices import UserRole
from apps.Module1_Authentication.models import User
from apps.Module5_Foundation.events import log_event
from apps.Module5_Foundation.notifications import notify

from ..models import CommunityMembership, CommunityPost, ContentStatus, MembershipStatus, PostComment, PostStatus
from . import chat, core, direct, limits, mentions, shape
from .discovery import profile_summary


def _member_users(community):
    return (
        User.objects.filter(community_memberships__community=community, community_memberships__status=MembershipStatus.ACTIVE)
        .select_related("candidate_profile")
        .prefetch_related("candidate_profile__education")
    )


def directory(actor, q="", request=None):
    """The team first, then members who have not hidden themselves. A list of rows (so it can be paged)."""
    q = (q or "").strip()
    community = actor.community
    team_users = User.objects.filter(pk__in=core.staff_of(community)).order_by("full_name")
    members = _member_users(community).filter(community_memberships__show_in_directory=True)
    if q:
        team_users = team_users.filter(full_name__icontains=q)
        members = members.filter(Q(full_name__icontains=q) | Q(candidate_profile__headline__icontains=q))
    joined = dict(CommunityMembership.objects.filter(community=community, status=MembershipStatus.ACTIVE).values_list("user_id", "joined_at"))
    rows = []
    for user in team_users:
        rows.append({**shape.person(user, community, request), "joined_at": None, "is_me": user.pk == actor.user.pk})
    for user in members.distinct().order_by("full_name", "id"):
        rows.append({**shape.person(user, community, request), "joined_at": joined.get(user.pk), "is_me": user.pk == actor.user.pk})
    return rows


def profile(actor, user_id, request=None):
    """One person's profile in this community. Someone who hid from the directory is visible only to themselves and the team."""
    community = actor.community
    if user_id in core.staff_of(community):
        user = User.objects.get(pk=user_id)
        return {**shape.person(user, community, request), "joined_at": None, "bio": "", "location": "", "skills": [], "institution": "", "degree": "", "counts": {"posts": 0, "comments": 0}, "can_message": False, "blocked": False}
    membership = CommunityMembership.objects.filter(community=community, user_id=user_id, status=MembershipStatus.ACTIVE).select_related("user__candidate_profile").first()
    if membership is None or (not membership.show_in_directory and user_id != actor.user.pk and not actor.is_team):
        raise NotFound("Member not found.")
    user = _member_users(community).get(pk=user_id)
    summary = profile_summary(user)
    candidate = getattr(user, "candidate_profile", None)
    data = {
        **shape.person(user, community, request), "joined_at": membership.joined_at, "bio": candidate.bio if candidate else "", "location": candidate.location if candidate else "",
        "skills": summary["skills"], "institution": summary["institution"], "degree": summary["degree"],
        "counts": {
            "posts": CommunityPost.objects.filter(community=community, author=user, status=PostStatus.PUBLISHED).count(),
            "comments": PostComment.objects.filter(post__community=community, author=user, status=ContentStatus.VISIBLE).count(),
        },
        "can_message": actor.user.role == UserRole.CANDIDATE and direct.can_message(actor.user, user), "blocked": actor.user.role == UserRole.CANDIDATE and direct.is_blocked(actor.user, user),
    }  # fmt: skip
    if actor.is_team:
        data["restriction"] = {"active": membership.is_restricted, "since": membership.restricted_at, "until": membership.restricted_until, "reason": membership.restriction_reason} if membership.restricted_at else None
        data["show_in_directory"] = membership.show_in_directory
    return data


def me(actor):
    from ..models import OFFICIAL_KINDS, MEMBER_KINDS

    restriction = actor.restriction()
    return {
        "user_id": actor.user.pk, "role": actor.role,
        "community": {"id": actor.community.pk, "name": actor.community.name, "status": actor.community.status, "company": actor.community.company.name},
        "post_kinds": [k.value for k in (*MEMBER_KINDS, *OFFICIAL_KINDS)] if actor.is_team else [k.value for k in MEMBER_KINDS],
        "can_moderate": actor.is_team, "read_only": actor.community.status != "active",
        "restriction": restriction, "show_in_directory": actor.membership.show_in_directory if actor.membership else True,
        "unread_chat": chat.unread(actor),
        "limits": {"post_chars": limits.POST_CHARS, "comment_chars": limits.COMMENT_CHARS, "chat_chars": limits.CHAT_CHARS, "dm_chars": limits.DM_CHARS, "pins": settings.COMMUNITY_MAX_PINNED, "mentions": settings.COMMUNITY_MAX_MENTIONS},
    }  # fmt: skip


def set_directory_visibility(actor, visible):
    if actor.membership is None:
        raise serializers.ValidationError({"show_in_directory": ["Only members can change this."]})
    CommunityMembership.objects.filter(pk=actor.membership.pk).update(show_in_directory=visible)
    actor.membership.show_in_directory = visible


# --- Restricting a member (team only) ---------------------------------------------------------------------------
def _target_membership(actor, user_id):
    membership = CommunityMembership.objects.select_for_update().select_related("user").filter(community=actor.community, user_id=user_id, status=MembershipStatus.ACTIVE).first()
    if membership is None:
        raise NotFound("Member not found.")
    return membership


def restrict(actor, user_id, reason, days=None):
    actor.ensure_team()
    reason = (reason or "").strip()
    if not reason:
        raise serializers.ValidationError({"reason": ["Say why, so the member understands."]})
    if days is not None and not 1 <= days <= settings.COMMUNITY_MAX_RESTRICT_DAYS:
        raise serializers.ValidationError({"days": [f"Choose 1 to {settings.COMMUNITY_MAX_RESTRICT_DAYS} days, or leave it empty until you lift it."]})
    with transaction.atomic():
        membership = _target_membership(actor, user_id)
        now = timezone.now()
        membership.restricted_at, membership.restricted_until = now, (now + timedelta(days=days)) if days else None
        membership.restricted_by, membership.restriction_reason = actor.user, reason[:500]
        membership.save(update_fields=["restricted_at", "restricted_until", "restricted_by", "restriction_reason"])
        until = f" until {timezone.localtime(membership.restricted_until):%d %b %Y}" if membership.restricted_until else ""
        notify(membership.user, "community_member_restricted", f"You were restricted in {actor.community.name}{until}", reason[:500], link=mentions.hub_link(actor.community, team=False), payload={"community_id": str(actor.community.pk)})
        log_event("community.member_restricted", actor=actor.user, company=actor.community.company_id, target=actor.community, summary="Member restricted", metadata={"days": days})
    return membership


def unrestrict(actor, user_id):
    actor.ensure_team()
    with transaction.atomic():
        membership = _target_membership(actor, user_id)
        if not membership.restricted_at:
            raise serializers.ValidationError({"detail": ["This member is not restricted."]})
        membership.restricted_at = membership.restricted_until = membership.restricted_by = None
        membership.restriction_reason = ""
        membership.save(update_fields=["restricted_at", "restricted_until", "restricted_by", "restriction_reason"])
        notify(membership.user, "community_member_unrestricted", f"Your restriction in {actor.community.name} was lifted", "", link=mentions.hub_link(actor.community, team=False), payload={"community_id": str(actor.community.pk)})
        log_event("community.member_unrestricted", actor=actor.user, company=actor.community.company_id, target=actor.community, summary="Member restriction lifted")
    return membership
