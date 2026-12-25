"""Who is acting inside a community hub: a member (a candidate with an active membership) or the community team (the owning
company's admins and HR managers). Anyone else gets 404, the same answer as for a community that does not exist."""
from dataclasses import dataclass
from typing import Any

from django.utils import timezone
from rest_framework.exceptions import NotFound

from apps.common.errors import ApiError
from apps.common.choices import UserRole
from apps.common.permissions import get_membership

from ..models import Community, CommunityMembership, CommunityStatus, MembershipStatus
from . import core


def restriction_message(restriction):
    until = restriction["until"]
    when = f" until {timezone.localtime(until):%d %b %Y, %H:%M}" if until else ""
    reason = f" Reason: {restriction['reason']}" if restriction.get("reason") else ""
    return f"The community team has restricted your account{when}, so you can read but not post, comment or chat.{reason}"


@dataclass
class Actor:
    user: Any
    community: Any
    is_team: bool
    membership: Any = None

    @property
    def role(self):
        return "team" if self.is_team else "member"

    def restriction(self):
        member = self.membership
        if member is not None and member.is_restricted:
            return {"until": member.restricted_until, "reason": member.restriction_reason}
        return None

    def ensure_can_write(self):
        """Posting, commenting, reacting and chatting: not in an archived community, not while restricted."""
        if self.community.status != CommunityStatus.ACTIVE:
            raise ApiError("This community is archived, so it is read-only.", "community_archived", 409)
        restriction = self.restriction()
        if restriction:
            raise ApiError(restriction_message(restriction), "restricted", 403)

    def ensure_team(self):
        if not self.is_team:
            raise ApiError("Only the community team can do this.", "team_only", 403)


def actor_for(user, community_id):
    """The acting person's standing in a community, or NotFound."""
    community = Community.objects.select_related("company").filter(pk=community_id).first()
    if community is None or not core.is_visible(community):
        raise NotFound("Community not found.")
    if user.role == UserRole.CANDIDATE:
        membership = CommunityMembership.objects.filter(community=community, user=user, status=MembershipStatus.ACTIVE).first()
        if membership is None:
            raise NotFound("Community not found.")
        return Actor(user, community, False, membership)
    seat = get_membership(user)
    if seat and seat.is_active and seat.company_id == community.company_id and seat.role in core.MANAGE_ROLES:
        return Actor(user, community, True)
    raise NotFound("Community not found.")


def participant_ids(community):
    """Everyone who may read the community's hub right now: active members and the team."""
    members = list(CommunityMembership.objects.filter(community=community, status=MembershipStatus.ACTIVE).values_list("user_id", flat=True))
    return set(members) | set(core.staff_of(community))
