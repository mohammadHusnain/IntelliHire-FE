"""The community hub WebSocket: a one-way push of "something changed" events. Writing always goes through the REST API.

Protocol
    client -> server
      text   {"type": "auth", "token": "<access token>"}   first message, within AUTH_SECONDS
      text   {"type": "refresh"}                            re-read my communities (after joining one)
      text   {"type": "ping"}
    server -> client
      text   {"event": "ready", "data": {"communities": [...ids]}}
      text   {"event": "pong", "data": {}}
      text   {"event": "<name>", "data": {...}}              post.created, comment.created, chat.message, dm.message, ...
      text   {"event": "error", "data": {"code": "...", "message": "..."}}

The token arrives in the first frame, never in the URL, so it cannot reach an access log. The socket joins one group per community the
person may read, plus a group of their own for direct messages. `membership.revoked` and `community.removed` take the community
group away again at once.
"""
import asyncio
import json
import logging

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer

from ..services.live import community_group, user_group

logger = logging.getLogger(__name__)

AUTH_SECONDS = 10
CLOSE_UNAUTHORISED = 4401
DROP_GROUP_EVENTS = {"membership.revoked", "community.removed"}


@database_sync_to_async
def _user_for(token):
    """The active user a valid access token belongs to, or None."""
    from rest_framework_simplejwt.tokens import AccessToken

    from apps.Module1_Authentication.authentication import StatusAwareJWTAuthentication

    try:
        validated = AccessToken(token)
        return StatusAwareJWTAuthentication().get_user(validated)
    except Exception:  # a bad token, a missing or suspended user: all the same answer
        return None


@database_sync_to_async
def _community_ids(user):
    """Every community this person may read right now: their active memberships, or the ones their company runs."""
    from apps.common.choices import CompanyStatus, UserRole
    from apps.common.permissions import get_membership

    from ..models import Community, CommunityMembership, CommunityStatus, MembershipStatus
    from ..services.core import MANAGE_ROLES

    readable = Community.objects.exclude(status=CommunityStatus.REMOVED).filter(company__status=CompanyStatus.APPROVED)
    if user.role == UserRole.CANDIDATE:
        ids = CommunityMembership.objects.filter(user=user, status=MembershipStatus.ACTIVE, community__in=readable).values_list("community_id", flat=True)
        return [str(pk) for pk in ids]
    seat = get_membership(user)
    if seat and seat.is_active and seat.role in MANAGE_ROLES:
        return [str(pk) for pk in readable.filter(company_id=seat.company_id).values_list("pk", flat=True)]
    return []


class CommunityLiveConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.user = None
        self.groups_joined = set()
        await self.accept()
        self.auth_timer = asyncio.create_task(self._auth_deadline())

    async def disconnect(self, code):
        timer = getattr(self, "auth_timer", None)
        if timer is not None:
            timer.cancel()
        for group in list(self.groups_joined):
            await self.channel_layer.group_discard(group, self.channel_name)
        self.groups_joined.clear()

    async def _auth_deadline(self):
        await asyncio.sleep(AUTH_SECONDS)
        if self.user is None:
            await self._send("error", {"code": "auth_timeout", "message": "Send your access token first."})
            await self.close(code=CLOSE_UNAUTHORISED)

    async def _send(self, event, data):
        await self.send(text_data=json.dumps({"event": event, "data": data}))

    async def receive(self, text_data=None, bytes_data=None):
        try:
            message = json.loads(text_data or "")
            kind = message.get("type") if isinstance(message, dict) else None
        except ValueError:
            kind, message = None, {}
        if self.user is None:
            if kind != "auth":
                await self._send("error", {"code": "auth_required", "message": "Send your access token first."})
                await self.close(code=CLOSE_UNAUTHORISED)
                return
            token = message.get("token")
            user = await _user_for(token) if isinstance(token, str) and token else None
            if user is None:
                await self._send("error", {"code": "invalid_token", "message": "That access token is not valid."})
                await self.close(code=CLOSE_UNAUTHORISED)
                return
            self.user = user
            self.auth_timer.cancel()
            await self._join(user_group(user.pk))
            await self._resync()
        elif kind == "refresh":
            await self._resync()
        elif kind == "ping":
            await self._send("pong", {})

    async def _join(self, group):
        if group not in self.groups_joined:
            await self.channel_layer.group_add(group, self.channel_name)
            self.groups_joined.add(group)

    async def _resync(self):
        """Join the group of every community I may read and leave the rest."""
        ids = await _community_ids(self.user)
        wanted = {community_group(pk) for pk in ids}
        for group in [g for g in self.groups_joined if g.startswith("community.") and g not in wanted]:
            await self.channel_layer.group_discard(group, self.channel_name)
            self.groups_joined.discard(group)
        for group in wanted:
            await self._join(group)
        await self._send("ready", {"communities": ids})

    async def hub_event(self, message):
        """A channel-layer message (`type: "hub.event"`): forward it, and drop the group first if access just ended."""
        text = message["text"]
        try:
            body = json.loads(text)
        except ValueError:
            return
        if body.get("event") in DROP_GROUP_EVENTS:
            community_id = (body.get("data") or {}).get("community_id")
            group = community_group(community_id)
            if group in self.groups_joined:
                await self.channel_layer.group_discard(group, self.channel_name)
                self.groups_joined.discard(group)
        await self.send(text_data=text)
