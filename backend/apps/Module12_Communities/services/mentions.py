"""@mentions. The client sends the ids of the people it mentioned next to the text; the server keeps only people who are really in
the community, remembers their names (so the text can be highlighted later) and tells them."""
from django.conf import settings
from rest_framework import serializers

from apps.Module1_Authentication.models import User
from apps.Module5_Foundation.notifications import notify_many, preference_enabled_user_ids

from ..models import CommunityMembership, MembershipStatus
from . import core


def resolve(community, ids):
    """`[{"id", "name"}]` for the distinct ids, in the order given. A person who is not in this community is an error."""
    ordered = []
    for value in ids or []:
        value = str(value)
        if value not in ordered:
            ordered.append(value)
    if not ordered:
        return []
    if len(ordered) > settings.COMMUNITY_MAX_MENTIONS:
        raise serializers.ValidationError({"mentions": [f"You can mention at most {settings.COMMUNITY_MAX_MENTIONS} people."]})
    members = {str(pk) for pk in CommunityMembership.objects.filter(community=community, status=MembershipStatus.ACTIVE, user_id__in=ordered).values_list("user_id", flat=True)}
    allowed = members | {str(pk) for pk in core.staff_of(community) if str(pk) in ordered}
    if any(value not in allowed for value in ordered):
        raise serializers.ValidationError({"mentions": ["You can only mention people in this community."]})
    names = {str(u.pk): u.full_name for u in User.objects.filter(pk__in=ordered)}
    return [{"id": value, "name": names[value]} for value in ordered]


def hub_link(community, *, team, post_id=None, tab=None):
    """Where a notification should take someone: the member's hub page, or the team's."""
    base = f"/company/community/{community.pk}/hub" if team else f"/candidate/communities/{community.pk}"
    params = [f"{key}={value}" for key, value in (("post", post_id), ("tab", tab)) if value]
    return base + (("?" + "&".join(params)) if params else "")


def notice_ids(user_ids):
    """Who wants in-app community notices (the existing preference, on by default)."""
    return preference_enabled_user_ids(user_ids, "in_app_communities", default=True)


def notify_people(community, user_ids, kind, title, body="", *, post_id=None, tab=None, payload=None):
    """One in-app notification each for `user_ids`, with a link that fits who they are (team or member)."""
    wanted = notice_ids(user_ids)
    if not wanted:
        return 0
    team = set(core.staff_of(community))
    sent = 0
    for team_flag, group in ((True, [u for u in wanted if u in team]), (False, [u for u in wanted if u not in team])):
        if group:
            sent += notify_many(group, kind, title, body[:200], link=hub_link(community, team=team_flag, post_id=post_id, tab=tab), payload={"community_id": str(community.pk), **(payload or {})})
    return sent


def notify_mentions(community, author, mentions, where, snippet, *, post_id=None, tab=None, skip=()):
    """Tell each mentioned person (except the author and anyone in `skip`)."""
    ids = [m["id"] for m in mentions if m["id"] != str(author.pk) and m["id"] not in {str(s) for s in skip}]
    return notify_people(community, ids, "community_mention", f"{author.full_name} mentioned you in {where}", snippet, post_id=post_id, tab=tab, payload={"post_id": str(post_id) if post_id else ""})
