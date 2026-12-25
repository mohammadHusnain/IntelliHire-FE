"""Community 2.0: direct messages and blocking, live events (publishing and the WebSocket consumer), notification behaviour for the hub."""
import json

import pytest
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer

from apps.common.choices import MemberRole
from apps.Module1_Authentication import auth_tokens
from apps.Module5_Foundation.models import Notification, NotificationPreference

from ..models import DirectMessage, DirectThread
from ..services import core, live
from .test_hub import hub, kinds_of, post

pytestmark = pytest.mark.django_db

DM = "/api/candidate/community-dms/"
BLOCKS = "/api/candidate/community-blocks/"


@pytest.fixture
def world(community, make_candidate, auth_client, clients):
    people = {}
    for name in ("Alice", "Bob", "Carol"):
        user = make_candidate(name=name)
        core.add_member(community, user, "request")
        people[name] = user
    return {
        "community": community, "users": people, **{name.lower(): auth_client(user) for name, user in people.items()},
        "admin": clients[MemberRole.ADMIN],
    }


def start(client, user, body="Hi there"):
    return client.post(DM, {"user_id": str(user.pk), "body": body}, format="json")


class TestDirectMessages:
    def test_start_a_conversation_and_reply(self, world):
        alice, bob = world["users"]["Alice"], world["users"]["Bob"]
        opened = start(world["alice"], bob)
        assert opened.status_code == 201, opened.content
        thread_id = opened.json()["thread_id"]
        assert opened.json()["message"]["body"] == "Hi there"
        reply = world["bob"].post(f"{DM}{thread_id}/messages/", {"body": "Hello Alice"}, format="json")
        assert reply.status_code == 201
        history = world["alice"].get(f"{DM}{thread_id}/messages/").json()
        assert [m["body"] for m in history["results"]] == ["Hi there", "Hello Alice"] and history["can_message"] is True
        assert history["other"]["full_name"] == "Bob" and "email" not in str(history)
        assert DirectThread.objects.get().user_low_id < DirectThread.objects.get().user_high_id
        assert alice.pk != bob.pk

    def test_starting_twice_reuses_the_same_conversation(self, world):
        bob = world["users"]["Bob"]
        first = start(world["alice"], bob).json()["thread_id"]
        second = start(world["alice"], bob, "Again").json()["thread_id"]
        back = start(world["bob"], world["users"]["Alice"], "From Bob").json()["thread_id"]
        assert first == second == back and DirectThread.objects.count() == 1 and DirectMessage.objects.count() == 3

    def test_the_conversation_list_has_unread_counts_and_latest_first(self, world):
        start(world["alice"], world["users"]["Bob"], "to bob")
        start(world["carol"], world["users"]["Bob"], "to bob too")
        rows = world["bob"].get(DM).json()["results"]
        assert [r["other"]["full_name"] for r in rows] == ["Carol", "Alice"] and [r["unread"] for r in rows] == [1, 1]
        assert rows[0]["last_message"]["body"] == "to bob too" and rows[0]["can_message"]
        assert world["bob"].get(f"{DM}unread/").json() == {"unread": 2}
        assert world["alice"].get(f"{DM}unread/").json() == {"unread": 0}

    def test_marking_read(self, world):
        thread = start(world["alice"], world["users"]["Bob"]).json()["thread_id"]
        assert world["bob"].post(f"{DM}{thread}/read/").json() == {"read": 1}
        assert world["bob"].get(f"{DM}unread/").json() == {"unread": 0}
        assert world["bob"].get(DM).json()["results"][0]["unread"] == 0

    def test_a_conversation_is_private_to_its_two_people(self, world):
        thread = start(world["alice"], world["users"]["Bob"], "secret").json()["thread_id"]
        for client in (world["carol"], world["admin"]):
            assert client.get(f"{DM}{thread}/messages/").status_code in (403, 404)
        assert world["carol"].get(f"{DM}{thread}/messages/").status_code == 404
        assert world["carol"].post(f"{DM}{thread}/messages/", {"body": "intrude"}, format="json").status_code == 404
        assert world["carol"].post(f"{DM}{thread}/read/").status_code == 404
        assert world["carol"].get(DM).json()["results"] == []

    def test_only_people_who_share_a_community_can_message(self, world, make_candidate):
        stranger = make_candidate(name="Stranger")
        assert start(world["alice"], stranger).status_code == 404
        assert start(world["alice"], world["users"]["Alice"]).status_code == 400  # yourself
        assert start(world["alice"], world["users"]["Bob"], "   ").status_code == 400

    def test_leaving_the_only_shared_community_ends_the_conversation(self, world):
        thread = start(world["alice"], world["users"]["Bob"]).json()["thread_id"]
        core.leave(world["community"], world["users"]["Bob"])
        refused = world["alice"].post(f"{DM}{thread}/messages/", {"body": "still there?"}, format="json")
        assert refused.status_code == 403 and refused.json()["code"] == "no_shared_community"
        history = world["alice"].get(f"{DM}{thread}/messages/").json()
        assert history["can_message"] is False and len(history["results"]) == 1  # the history can still be read

    def test_the_team_cannot_use_direct_messages(self, world):
        assert world["admin"].get(DM).status_code == 403
        assert world["admin"].post(DM, {"user_id": str(world["users"]["Alice"].pk), "body": "x"}, format="json").status_code == 403

    def test_history_pages_backwards(self, world, settings):
        settings.COMMUNITY_CHAT_PAGE = 2
        thread = start(world["alice"], world["users"]["Bob"], "m0").json()["thread_id"]
        for i in (1, 2, 3):
            world["alice"].post(f"{DM}{thread}/messages/", {"body": f"m{i}"}, format="json")
        page = world["bob"].get(f"{DM}{thread}/messages/").json()
        assert [m["body"] for m in page["results"]] == ["m2", "m3"] and page["has_more"]
        older = world["bob"].get(f"{DM}{thread}/messages/", {"before": page["results"][0]["id"]}).json()
        assert [m["body"] for m in older["results"]] == ["m0", "m1"] and not older["has_more"]

    def test_one_notice_per_unread_stretch(self, world):
        bob = world["users"]["Bob"]
        thread = start(world["alice"], bob, "one").json()["thread_id"]
        world["alice"].post(f"{DM}{thread}/messages/", {"body": "two"}, format="json")
        world["alice"].post(f"{DM}{thread}/messages/", {"body": "three"}, format="json")
        assert kinds_of(bob) == ["community_message"]
        notice = Notification.objects.get(user=bob)
        assert notice.link == f"/candidate/community-messages?thread={thread}" and notice.title == "New message from Alice"
        world["bob"].post(f"{DM}{thread}/read/")
        world["alice"].post(f"{DM}{thread}/messages/", {"body": "four"}, format="json")
        assert kinds_of(bob) == ["community_message", "community_message"]

    def test_the_opt_out_preference_silences_the_notice_not_the_message(self, world):
        bob = world["users"]["Bob"]
        NotificationPreference.objects.create(user=bob, in_app_communities=False)
        start(world["alice"], bob)
        assert kinds_of(bob) == [] and world["bob"].get(f"{DM}unread/").json() == {"unread": 1}


class TestBlocking:
    def test_blocking_stops_messages_both_ways(self, world):
        alice, bob = world["users"]["Alice"], world["users"]["Bob"]
        thread = start(world["alice"], bob).json()["thread_id"]
        blocked = world["bob"].post(BLOCKS, {"user_id": str(alice.pk)}, format="json")
        assert blocked.status_code == 201 and blocked.json()["full_name"] == "Alice"
        to_bob = world["alice"].post(f"{DM}{thread}/messages/", {"body": "hello?"}, format="json")
        assert to_bob.status_code == 403 and to_bob.json()["code"] == "blocked"
        from_bob = world["bob"].post(f"{DM}{thread}/messages/", {"body": "hi"}, format="json")
        assert from_bob.status_code == 403 and from_bob.json()["code"] == "blocked"
        assert start(world["alice"], bob).status_code == 403
        assert world["alice"].get(f"{DM}{thread}/messages/").json()["can_message"] is False
        profile = world["alice"].get(hub(world["community"], f"members/{bob.pk}/")).json()
        assert profile["can_message"] is False

    def test_blocking_is_idempotent_listed_and_reversible(self, world):
        alice, bob = world["users"]["Alice"], world["users"]["Bob"]
        for _ in range(2):
            assert world["bob"].post(BLOCKS, {"user_id": str(alice.pk)}, format="json").status_code == 201
        assert [p["full_name"] for p in world["bob"].get(BLOCKS).json()] == ["Alice"]
        assert world["alice"].get(BLOCKS).json() == []  # the blocked person is not told
        assert world["bob"].delete(f"{BLOCKS}{alice.pk}/").status_code == 204
        assert world["bob"].get(BLOCKS).json() == []
        assert start(world["alice"], bob).status_code == 201

    def test_you_cannot_block_yourself_or_a_non_candidate(self, world, team):
        company, users = team
        me = world["users"]["Bob"]
        assert world["bob"].post(BLOCKS, {"user_id": str(me.pk)}, format="json").status_code == 404
        assert world["bob"].post(BLOCKS, {"user_id": str(users[MemberRole.ADMIN].pk)}, format="json").status_code == 404

    def test_a_blocked_person_still_shares_the_community_feed(self, world):
        world["bob"].post(BLOCKS, {"user_id": str(world["users"]["Alice"].pk)}, format="json")
        assert post(world["alice"], world["community"]).status_code == 201
        assert world["bob"].get(hub(world["community"], "posts/")).json()["count"] == 1


class FakeLayer:
    """Records what would be pushed (a real in-memory layer binds its queues to one event loop, which a sync test client cannot share)."""

    def __init__(self):
        self.sent = []

    async def group_send(self, group, message):
        self.sent.append((group, json.loads(message["text"])))


@pytest.fixture
def layer(monkeypatch):
    fake = FakeLayer()
    monkeypatch.setattr(live, "get_channel_layer", lambda: fake)
    return fake


class TestPublishing:
    def test_events_are_sent_only_after_the_transaction_commits(self, world, layer, django_capture_on_commit_callbacks):
        community = world["community"]
        with django_capture_on_commit_callbacks(execute=False) as callbacks:
            created = post(world["alice"], community)
        assert created.status_code == 201 and layer.sent == []
        for callback in callbacks:
            callback()
        assert [(g, e["event"]) for g, e in layer.sent] == [(live.community_group(community.pk), "post.created")]
        assert layer.sent[0][1]["data"]["post_id"] == created.json()["id"]

    def test_chat_comment_and_removal_events(self, world, layer, django_capture_on_commit_callbacks):
        c = world["community"]
        with django_capture_on_commit_callbacks(execute=True):
            pid = post(world["alice"], c).json()["id"]
            world["bob"].post(hub(c, f"posts/{pid}/comments/"), {"body": "hi"}, format="json")
            sent = world["bob"].post(hub(c, "chat/"), {"body": "live message"}, format="json").json()
            world["admin"].post(hub(c, f"chat/{sent['id']}/remove/"), {"reason": "x"}, format="json")
            world["admin"].post(hub(c, f"posts/{pid}/remove/"), {"reason": "x"}, format="json")
        events = [e for _, e in layer.sent]
        assert [e["event"] for e in events] == ["post.created", "comment.created", "chat.message", "chat.removed", "post.removed"]
        assert {g for g, _ in layer.sent} == {live.community_group(c.pk)}
        assert events[2]["data"]["message"]["body"] == "live message" and events[2]["data"]["message"]["sender"]["full_name"] == "Bob"
        assert "@example.com" not in json.dumps(events)

    def test_direct_messages_go_to_both_people_only(self, world, layer, django_capture_on_commit_callbacks):
        alice, bob, carol = (world["users"][n] for n in ("Alice", "Bob", "Carol"))
        with django_capture_on_commit_callbacks(execute=True):
            start(world["alice"], bob, "for bob only")
        assert sorted(g for g, _ in layer.sent) == sorted([live.user_group(alice.pk), live.user_group(bob.pk)])
        assert live.user_group(carol.pk) not in {g for g, _ in layer.sent} and {e["event"] for _, e in layer.sent} == {"dm.message"}

    def test_a_dead_channel_layer_never_fails_the_request(self, world, django_capture_on_commit_callbacks, monkeypatch):
        def boom():
            raise ConnectionError("redis is down")

        monkeypatch.setattr(live, "get_channel_layer", boom)
        with django_capture_on_commit_callbacks(execute=True):
            assert post(world["alice"], world["community"]).status_code == 201

    def test_leaving_removing_and_community_removal_publish_revocations(self, world, layer, django_capture_on_commit_callbacks):
        c = world["community"]
        bob, carol = world["users"]["Bob"], world["users"]["Carol"]
        with django_capture_on_commit_callbacks(execute=True):
            core.remove_member(c, bob.pk, None, "Spam")
            core.leave(c, carol)
        assert layer.sent == [
            (live.user_group(bob.pk), {"event": "membership.revoked", "data": {"community_id": str(c.pk)}}),
            (live.user_group(carol.pk), {"event": "membership.revoked", "data": {"community_id": str(c.pk)}}),
        ]
        layer.sent.clear()
        with django_capture_on_commit_callbacks(execute=True):
            core.remove(c, None, "Closed")
        assert layer.sent == [(live.community_group(c.pk), {"event": "community.removed", "data": {"community_id": str(c.pk)}})]


class Communicator:
    """A WebSocket test client for the consumer (channels.testing needs daphne, which this project does not use)."""

    def __init__(self):
        from asgiref.testing import ApplicationCommunicator

        from ..live.consumer import CommunityLiveConsumer

        scope = {"type": "websocket", "path": "/ws/communities/live/", "headers": [], "query_string": b"", "subprotocols": []}
        self.app = ApplicationCommunicator(CommunityLiveConsumer.as_asgi(), scope)

    async def connect(self):
        await self.app.send_input({"type": "websocket.connect"})
        return (await self.app.receive_output(timeout=5))["type"] == "websocket.accept", None

    async def send_json_to(self, data):
        await self.app.send_input({"type": "websocket.receive", "text": json.dumps(data)})

    async def receive_output(self):
        return await self.app.receive_output(timeout=5)

    async def receive_json_from(self):
        return json.loads((await self.receive_output())["text"])

    async def receive_nothing(self, timeout=0.1):
        return await self.app.receive_nothing(timeout=timeout)

    async def disconnect(self):
        await self.app.send_input({"type": "websocket.disconnect", "code": 1000})
        await self.app.wait(timeout=5)


def communicator():
    return Communicator()


def token_for(user):
    return auth_tokens.issue_tokens(user)["access"]


@pytest.mark.django_db(transaction=True)
class TestWebSocket:
    def run(self, coroutine):
        import asyncio

        return asyncio.run(coroutine())

    def test_authentication_then_events_for_my_communities_only(self, community, make_candidate, team):
        member, outsider = make_candidate(name="Member"), make_candidate(name="Outsider")
        core.add_member(community, member, "request")
        member_token, outsider_token = token_for(member), token_for(outsider)

        async def scenario():
            ws = communicator()
            connected, _ = await ws.connect()
            assert connected
            await ws.send_json_to({"type": "auth", "token": member_token})
            ready = await ws.receive_json_from()
            assert ready == {"event": "ready", "data": {"communities": [str(community.pk)]}}
            layer = get_channel_layer()
            await layer.group_send(live.community_group(community.pk), {"type": "hub.event", "text": json.dumps({"event": "chat.message", "data": {"x": 1}})})
            assert await ws.receive_json_from() == {"event": "chat.message", "data": {"x": 1}}
            await ws.send_json_to({"type": "ping"})
            assert (await ws.receive_json_from())["event"] == "pong"
            await ws.disconnect()

            other = communicator()
            await other.connect()
            await other.send_json_to({"type": "auth", "token": outsider_token})
            assert (await other.receive_json_from())["data"] == {"communities": []}
            await layer.group_send(live.community_group(community.pk), {"type": "hub.event", "text": json.dumps({"event": "chat.message", "data": {}})})
            assert await other.receive_nothing(timeout=0.1)
            await other.disconnect()

        self.run(scenario)

    def test_the_team_listens_to_its_companys_communities(self, community, team):
        company, users = team
        cases = ((token_for(users[MemberRole.ADMIN]), [str(community.pk)]), (token_for(users[MemberRole.RECRUITER]), []))

        async def scenario():
            for token, expected in cases:
                ws = communicator()
                await ws.connect()
                await ws.send_json_to({"type": "auth", "token": token})
                assert (await ws.receive_json_from())["data"]["communities"] == expected
                await ws.disconnect()

        self.run(scenario)

    def test_a_bad_token_or_a_missing_auth_frame_is_refused(self, community, make_candidate):
        async def scenario():
            ws = communicator()
            await ws.connect()
            await ws.send_json_to({"type": "auth", "token": "garbage"})
            assert (await ws.receive_json_from())["data"]["code"] == "invalid_token"
            assert (await ws.receive_output())["type"] == "websocket.close"

            early = communicator()
            await early.connect()
            await early.send_json_to({"type": "ping"})
            assert (await early.receive_json_from())["data"]["code"] == "auth_required"
            assert (await early.receive_output())["type"] == "websocket.close"

        self.run(scenario)

    def test_a_suspended_user_cannot_connect(self, community, make_candidate):
        user = make_candidate(name="Soon suspended")
        token = token_for(user)
        user.status = "suspended"
        user.save(update_fields=["status"])

        async def scenario():
            ws = communicator()
            await ws.connect()
            await ws.send_json_to({"type": "auth", "token": token})
            assert (await ws.receive_json_from())["data"]["code"] == "invalid_token"

        self.run(scenario)

    def test_removal_takes_the_room_away_at_once(self, community, make_candidate):
        member = make_candidate(name="Member")
        core.add_member(community, member, "request")
        token = token_for(member)

        async def scenario():
            ws = communicator()
            await ws.connect()
            await ws.send_json_to({"type": "auth", "token": token})
            await ws.receive_json_from()
            layer = get_channel_layer()
            revoked = json.dumps({"event": "membership.revoked", "data": {"community_id": str(community.pk)}})
            await layer.group_send(live.user_group(member.pk), {"type": "hub.event", "text": revoked})
            assert (await ws.receive_json_from())["event"] == "membership.revoked"
            await layer.group_send(live.community_group(community.pk), {"type": "hub.event", "text": json.dumps({"event": "chat.message", "data": {}})})
            assert await ws.receive_nothing(timeout=0.1)
            await ws.disconnect()

        self.run(scenario)

    def test_refresh_picks_up_a_newly_joined_community(self, community, make_candidate):
        member = make_candidate(name="Joiner")
        token = token_for(member)

        async def scenario():
            import asyncio

            from django.db import connection

            def join():
                core.add_member(community, member, "request")
                connection.close()  # this thread's own connection must not outlive the test database

            ws = communicator()
            await ws.connect()
            await ws.send_json_to({"type": "auth", "token": token})
            assert (await ws.receive_json_from())["data"]["communities"] == []
            await asyncio.to_thread(join)
            await ws.send_json_to({"type": "refresh"})
            assert (await ws.receive_json_from())["data"]["communities"] == [str(community.pk)]
            await ws.disconnect()

        self.run(scenario)
