"""Community 2.0: feed, comments, reactions, mentions, notifications, group chat, member directory, restrictions, reports, moderation."""
import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from apps.common.choices import MemberRole
from apps.Module5_Foundation.models import ActivityEvent, Notification
from apps.Module13_PlatformAdmin.models import FlagStatus, FlagTarget, ModerationFlag

from ..models import ChatMessage, CommunityPost, ContentStatus, PostComment, PostStatus
from ..services import core

pytestmark = pytest.mark.django_db


def hub(community, path=""):
    return f"/api/communities/{community.pk}/hub/{path}"


def png(name="a.png", size=(8, 8)):
    buffer = io.BytesIO()
    Image.new("RGB", size, "red").save(buffer, format="PNG")
    return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/png")


@pytest.fixture
def world(community, make_candidate, auth_client, clients):
    """An active community with three members (Alice, Bob, Carol) and the company team (admin, HR manager)."""
    people = {}
    for name in ("Alice", "Bob", "Carol"):
        user = make_candidate(name=name)
        core.add_member(community, user, "request")
        people[name] = user
    return {
        "community": community, "users": people, **{name.lower(): auth_client(user) for name, user in people.items()},
        "admin": clients[MemberRole.ADMIN], "hr": clients[MemberRole.HR_MANAGER], "recruiter": clients[MemberRole.RECRUITER], "viewer": clients[MemberRole.VIEWER],
    }


def post(client, community, **body):
    body = {"kind": "text", "body": "Hello everyone", **body}
    return client.post(hub(community, "posts/"), body, format="json")


def comment(client, community, post_id, body="Nice", **extra):
    return client.post(hub(community, f"posts/{post_id}/comments/"), {"body": body, **extra}, format="json")


def kinds_of(user):
    return list(Notification.objects.filter(user=user).values_list("kind", flat=True))


class TestAccess:
    def test_strangers_and_non_members_get_404(self, world, make_candidate, auth_client):
        outsider = auth_client(make_candidate(name="Outsider"))
        assert outsider.get(hub(world["community"], "posts/")).status_code == 404
        assert outsider.get(hub(world["community"], "me/")).status_code == 404

    def test_a_removed_member_loses_access(self, world):
        community = world["community"]
        assert world["bob"].get(hub(community, "posts/")).status_code == 200
        core.remove_member(community, world["users"]["Bob"].pk, None, "Spam")
        assert world["bob"].get(hub(community, "posts/")).status_code == 404

    def test_recruiters_and_viewers_are_not_the_team(self, world):
        assert world["recruiter"].get(hub(world["community"], "posts/")).status_code == 404
        assert world["viewer"].get(hub(world["community"], "me/")).status_code == 404

    def test_admin_and_hr_manager_are_the_team(self, world):
        for who in ("admin", "hr"):
            me = world[who].get(hub(world["community"], "me/")).json()
            assert me["role"] == "team" and me["can_moderate"] and "announcement" in me["post_kinds"]

    def test_a_member_sees_member_kinds_only(self, world):
        me = world["alice"].get(hub(world["community"], "me/")).json()
        assert me["role"] == "member" and not me["can_moderate"] and me["user_id"] == str(world["users"]["Alice"].pk)
        assert set(me["post_kinds"]) == {"text", "question", "resource", "image"}

    def test_another_companys_team_gets_404(self, world, member_factory, auth_client):
        other = auth_client(member_factory(MemberRole.ADMIN))
        assert other.get(hub(world["community"], "posts/")).status_code == 404

    def test_an_unknown_community_is_404(self, world):
        assert world["alice"].get("/api/communities/00000000-0000-0000-0000-000000000000/hub/posts/").status_code == 404


class TestPosts:
    def test_a_member_posts_text(self, world):
        response = post(world["alice"], world["community"], body="Anyone at the career fair?")
        assert response.status_code == 201
        data = response.json()
        assert data["kind"] == "text" and not data["official"] and data["author"]["full_name"] == "Alice" and data["comment_count"] == 0
        assert data["permissions"]["can_delete"] and not data["permissions"]["can_pin"]

    def test_a_member_cannot_post_official_kinds(self, world):
        for kind in ("job", "internship", "event", "announcement"):
            response = post(world["alice"], world["community"], kind=kind, title="Hiring", body="Details")
            assert response.status_code == 403 and response.json()["code"] == "official_only", kind
        assert CommunityPost.objects.filter(community=world["community"]).count() == 0

    def test_the_team_posts_an_announcement(self, world):
        response = post(world["admin"], world["community"], kind="announcement", title="Welcome", body="Read the rules")
        assert response.status_code == 201 and response.json()["official"] and response.json()["author"]["role"] == "team"

    def test_each_kind_needs_its_own_fields(self, world):
        c = world["community"]
        assert post(world["alice"], c, kind="question", body="Why?").status_code == 400  # a question needs a title
        assert post(world["alice"], c, kind="resource", title="Guide").status_code == 400  # a resource needs a link
        assert post(world["alice"], c, kind="image", body="look").status_code == 400  # an image needs a picture
        assert post(world["alice"], c, kind="text", body="   ").status_code == 400  # a discussion needs text
        assert post(world["admin"], c, kind="job", title="Dev", body="").status_code == 400  # official kinds need details
        assert post(world["alice"], c, kind="resource", title="Guide", link_url="javascript:alert(1)").status_code == 400
        assert post(world["alice"], c, kind="resource", title="Guide", link_url="https://example.com/guide").status_code == 201

    def test_an_image_post(self, world):
        response = world["alice"].post(hub(world["community"], "posts/"), {"kind": "image", "body": "My booth", "image": png()}, format="multipart")
        assert response.status_code == 201, response.content
        assert response.json()["image_url"].startswith("http")

    def test_a_bad_image_is_refused(self, world):
        fake = SimpleUploadedFile("a.png", b"GIF89a not a png", content_type="image/png")
        response = world["alice"].post(hub(world["community"], "posts/"), {"kind": "image", "image": fake}, format="multipart")
        assert response.status_code == 400

    def test_a_job_post_must_use_a_published_job_of_the_company(self, world, team, job_factory):
        company, users = team
        open_job = job_factory(company, users[MemberRole.ADMIN], status="open")
        draft = job_factory(company, users[MemberRole.ADMIN], status="draft")
        ok = post(world["admin"], world["community"], kind="job", title="Engineer", body="Apply", job=str(open_job.pk))
        assert ok.status_code == 201 and ok.json()["job_id"] == str(open_job.pk)
        assert post(world["admin"], world["community"], kind="job", title="Engineer", body="Apply", job=str(draft.pk)).status_code == 400

    def test_mentions_must_be_people_in_the_community(self, world, make_candidate):
        stranger = make_candidate(name="Stranger")
        bob = world["users"]["Bob"]
        assert post(world["alice"], world["community"], body="hi", mentions=[str(stranger.pk)]).status_code == 400
        ok = post(world["alice"], world["community"], body="hi @Bob", mentions=[str(bob.pk), str(bob.pk)])
        assert ok.status_code == 201 and [m["id"] for m in ok.json()["mentions"]] == [str(bob.pk)]
        assert "community_mention" in kinds_of(bob)

    def test_edit_marks_the_post_edited_and_only_the_author_may(self, world):
        created = post(world["alice"], world["community"]).json()
        url = hub(world["community"], f"posts/{created['id']}/")
        assert world["bob"].patch(url, {"body": "hacked"}, format="json").status_code == 403
        edited = world["alice"].patch(url, {"body": "Updated text"}, format="json")
        assert edited.status_code == 200 and edited.json()["body"] == "Updated text" and edited.json()["edited_at"]

    def test_the_author_can_delete_but_others_cannot(self, world):
        created = post(world["alice"], world["community"]).json()
        url = hub(world["community"], f"posts/{created['id']}/")
        assert world["bob"].delete(url).status_code == 403
        assert world["alice"].delete(url).status_code == 204
        assert world["bob"].get(url).status_code == 404
        assert CommunityPost.objects.get(pk=created["id"]).status == PostStatus.REMOVED

    def test_the_team_removes_a_post_with_a_reason_and_the_author_is_told(self, world):
        created = post(world["alice"], world["community"]).json()
        url = hub(world["community"], f"posts/{created['id']}/remove/")
        assert world["bob"].post(url, {"reason": "nope"}, format="json").status_code == 403
        assert world["admin"].post(url, {}, format="json").status_code == 400
        assert world["admin"].post(url, {"reason": "Off topic"}, format="json").status_code == 204
        row = CommunityPost.objects.get(pk=created["id"])
        assert row.status == PostStatus.REMOVED and row.removed_reason == "Off topic" and not row.is_pinned
        assert "community_content_removed" in kinds_of(world["users"]["Alice"])
        assert ActivityEvent.objects.filter(event_type="community.post_removed").exists()

    def test_a_post_is_shown_with_its_comment_count_and_reaction_summary(self, world):
        created = post(world["alice"], world["community"]).json()
        comment(world["bob"], world["community"], created["id"])
        world["bob"].put(hub(world["community"], f"posts/{created['id']}/reaction/"), {"kind": "like"}, format="json")
        data = world["carol"].get(hub(world["community"], f"posts/{created['id']}/")).json()
        assert data["comment_count"] == 1 and data["reactions"] == {"counts": {"like": 1}, "total": 1, "mine": None}


class TestFeed:
    @pytest.fixture
    def feed(self, world):
        c = world["community"]
        a = post(world["alice"], c, body="Python study group tonight").json()
        q = post(world["bob"], c, kind="question", title="How do I prepare for system design?", body="Any tips?").json()
        r = post(world["carol"], c, kind="resource", title="SQL cheat sheet", link_url="https://example.com/sql").json()
        n = post(world["admin"], c, kind="announcement", title="Office hours", body="Fridays at 3").json()
        return {"text": a, "question": q, "resource": r, "announcement": n}

    def ids(self, response):
        assert response.status_code == 200, response.content
        return [row["id"] for row in response.json()["results"]]

    def test_newest_first(self, world, feed):
        assert self.ids(world["alice"].get(hub(world["community"], "posts/"))) == [feed[k]["id"] for k in ("announcement", "resource", "question", "text")]

    def test_pinned_posts_come_first(self, world, feed):
        c = world["community"]
        assert world["admin"].post(hub(c, f"posts/{feed['text']['id']}/pin/"), {"pinned": True}, format="json").status_code == 200
        assert self.ids(world["alice"].get(hub(c, "posts/")))[0] == feed["text"]["id"]
        assert self.ids(world["alice"].get(hub(c, "posts/"), {"pinned": "true"})) == [feed["text"]["id"]]

    def test_filter_by_kind_and_official(self, world, feed):
        c = world["community"]
        assert self.ids(world["alice"].get(hub(c, "posts/"), {"kind": "question,resource"})) == [feed["resource"]["id"], feed["question"]["id"]]
        assert self.ids(world["alice"].get(hub(c, "posts/"), {"official": "true"})) == [feed["announcement"]["id"]]
        assert feed["announcement"]["id"] not in self.ids(world["alice"].get(hub(c, "posts/"), {"official": "false"}))
        assert world["alice"].get(hub(c, "posts/"), {"kind": "bogus"}).status_code == 400

    def test_search_covers_title_text_and_author_name(self, world, feed):
        c = world["community"]
        assert self.ids(world["alice"].get(hub(c, "posts/"), {"q": "system design"})) == [feed["question"]["id"]]
        assert self.ids(world["alice"].get(hub(c, "posts/"), {"q": "study group"})) == [feed["text"]["id"]]
        assert self.ids(world["alice"].get(hub(c, "posts/"), {"q": "carol"})) == [feed["resource"]["id"]]
        assert self.ids(world["alice"].get(hub(c, "posts/"), {"q": "zzz"})) == []

    def test_author_me_and_unanswered(self, world, feed):
        c = world["community"]
        assert self.ids(world["bob"].get(hub(c, "posts/"), {"author": "me"})) == [feed["question"]["id"]]
        assert self.ids(world["alice"].get(hub(c, "posts/"), {"unanswered": "true"})) == [feed["question"]["id"]]
        comment(world["alice"], c, feed["question"]["id"], "Start with the basics")
        assert self.ids(world["alice"].get(hub(c, "posts/"), {"unanswered": "true"})) == []

    def test_popular_sorts_by_discussion(self, world, feed):
        c = world["community"]
        comment(world["alice"], c, feed["resource"]["id"], "Thanks")
        comment(world["bob"], c, feed["resource"]["id"], "Great")
        assert self.ids(world["alice"].get(hub(c, "posts/"), {"sort": "popular"}))[0] == feed["resource"]["id"]
        assert world["alice"].get(hub(c, "posts/"), {"sort": "bogus"}).status_code == 400

    def test_removed_posts_are_gone_and_the_feed_is_paged(self, world, feed):
        c = world["community"]
        world["admin"].post(hub(c, f"posts/{feed['text']['id']}/remove/"), {"reason": "x"}, format="json")
        response = world["alice"].get(hub(c, "posts/"), {"page_size": 2})
        body = response.json()
        assert body["count"] == 3 and len(body["results"]) == 2 and feed["text"]["id"] not in self.ids(response)

    def test_another_communitys_posts_never_appear(self, world, team, make_candidate, auth_client):
        company, users = team
        other = core.create(company, users[MemberRole.ADMIN], {"name": "Other circle", "description": "d", "mission": "m", "join_mode": "invite_only"})
        outsider = make_candidate(name="Other member")
        core.add_member(other, outsider, "invitation")
        mine = auth_client(outsider)
        assert post(mine, other, body="Secret plans").status_code == 201
        post(world["alice"], world["community"], body="Ours")
        assert [r["body"] for r in world["alice"].get(hub(world["community"], "posts/")).json()["results"]] == ["Ours"]
        assert world["alice"].get(hub(other, "posts/")).status_code == 404


class TestPinning:
    def test_only_the_team_pins_and_the_limit_holds(self, world, settings):
        settings.COMMUNITY_MAX_PINNED = 2
        c = world["community"]
        ids = [post(world["alice"], c, body=f"post {i}").json()["id"] for i in range(3)]
        assert world["alice"].post(hub(c, f"posts/{ids[0]}/pin/"), {"pinned": True}, format="json").status_code == 403
        assert world["admin"].post(hub(c, f"posts/{ids[0]}/pin/"), {"pinned": True}, format="json").status_code == 200
        assert world["admin"].post(hub(c, f"posts/{ids[1]}/pin/"), {"pinned": True}, format="json").status_code == 200
        full = world["admin"].post(hub(c, f"posts/{ids[2]}/pin/"), {"pinned": True}, format="json")
        assert full.status_code == 409 and full.json()["code"] == "pin_limit"
        assert world["admin"].post(hub(c, f"posts/{ids[0]}/pin/"), {"pinned": False}, format="json").json()["is_pinned"] is False
        assert world["admin"].post(hub(c, f"posts/{ids[2]}/pin/"), {"pinned": True}, format="json").status_code == 200

    def test_pinning_an_already_pinned_post_is_allowed_at_the_limit(self, world, settings):
        settings.COMMUNITY_MAX_PINNED = 1
        c = world["community"]
        pid = post(world["alice"], c).json()["id"]
        for _ in range(2):
            assert world["admin"].post(hub(c, f"posts/{pid}/pin/"), {"pinned": True}, format="json").status_code == 200

    def test_staff_archiving_a_post_unpins_it(self, world, team):
        c = world["community"]
        pid = post(world["admin"], c, kind="announcement", title="T", body="B").json()["id"]
        world["admin"].post(hub(c, f"posts/{pid}/pin/"), {"pinned": True}, format="json")
        assert world["admin"].delete(f"/api/company/communities/{c.pk}/posts/{pid}/").status_code in (200, 204)
        row = CommunityPost.objects.get(pk=pid)
        assert row.status == PostStatus.ARCHIVED and not row.is_pinned


class TestComments:
    def test_comment_thread_with_replies(self, world):
        c = world["community"]
        pid = post(world["alice"], c).json()["id"]
        top = comment(world["bob"], c, pid, "First").json()
        reply = comment(world["carol"], c, pid, "Reply to Bob", parent_id=top["id"]).json()
        deeper = comment(world["alice"], c, pid, "Reply to Carol", parent_id=reply["id"]).json()
        assert reply["parent_id"] == top["id"] and reply["reply_to"]["full_name"] == "Bob"
        assert deeper["parent_id"] == top["id"] and deeper["reply_to"]["full_name"] == "Carol"  # one level only
        thread = world["bob"].get(hub(c, f"posts/{pid}/comments/")).json()["results"]
        assert len(thread) == 1 and [r["body"] for r in thread[0]["replies"]] == ["Reply to Bob", "Reply to Carol"]
        assert world["bob"].get(hub(c, f"posts/{pid}/")).json()["comment_count"] == 3

    def test_a_reply_needs_a_real_parent_on_the_same_post(self, world):
        c = world["community"]
        p1, p2 = post(world["alice"], c).json()["id"], post(world["alice"], c).json()["id"]
        foreign = comment(world["bob"], c, p2).json()["id"]
        assert comment(world["bob"], c, p1, parent_id=foreign).status_code == 404
        assert comment(world["bob"], c, p1, parent_id="00000000-0000-0000-0000-000000000000").status_code == 404

    def test_notifications_for_comment_reply_and_mention_are_not_duplicated(self, world):
        c = world["community"]
        alice, bob, carol = (world["users"][n] for n in ("Alice", "Bob", "Carol"))
        pid = post(world["alice"], c).json()["id"]
        top = comment(world["bob"], c, pid, "Nice post").json()
        assert kinds_of(alice) == ["community_comment"]
        # Alice replies to Bob and mentions him again: Bob gets one "reply" notice, not a reply plus a mention
        comment(world["alice"], c, pid, "Thanks Bob", parent_id=top["id"], mentions=[str(bob.pk), str(carol.pk)])
        assert kinds_of(bob) == ["community_reply"]
        assert kinds_of(carol) == ["community_mention"]
        # commenting on your own post tells nobody (including yourself)
        before = Notification.objects.count()
        comment(world["alice"], c, pid, "Anything else?")
        assert Notification.objects.filter(user=alice).count() == 1 and Notification.objects.count() == before

    def test_edit_and_delete_are_the_authors_only(self, world):
        c = world["community"]
        pid = post(world["alice"], c).json()["id"]
        cid = comment(world["bob"], c, pid, "Original").json()["id"]
        url = hub(c, f"comments/{cid}/")
        assert world["alice"].patch(url, {"body": "x"}, format="json").status_code == 403
        assert world["bob"].patch(url, {"body": "Fixed"}, format="json").json()["body"] == "Fixed"
        assert world["alice"].delete(url).status_code == 403
        assert world["bob"].delete(url).status_code == 204
        assert world["bob"].patch(url, {"body": "again"}, format="json").status_code == 404
        assert world["alice"].get(hub(c, f"posts/{pid}/comments/")).json()["results"] == []

    def test_a_removed_comment_with_replies_stays_as_a_notice(self, world):
        c = world["community"]
        pid = post(world["alice"], c).json()["id"]
        top = comment(world["bob"], c, pid, "Rude comment").json()
        comment(world["carol"], c, pid, "Please be kind", parent_id=top["id"])
        assert world["admin"].post(hub(c, f"comments/{top['id']}/remove/"), {"reason": "Rude"}, format="json").status_code == 204
        thread = world["alice"].get(hub(c, f"posts/{pid}/comments/")).json()["results"]
        assert thread[0]["status"] == "removed" and thread[0]["body"] == "" and thread[0]["author"] is None
        assert thread[0]["removed_notice"] == "Removed by a moderator." and len(thread[0]["replies"]) == 1
        assert "Rude comment" not in str(thread)
        assert "community_content_removed" in kinds_of(world["users"]["Bob"])

    def test_a_locked_post_refuses_member_comments_but_not_the_teams(self, world):
        c = world["community"]
        pid = post(world["alice"], c).json()["id"]
        assert world["alice"].post(hub(c, f"posts/{pid}/lock/"), {"locked": True}, format="json").status_code == 403
        assert world["admin"].post(hub(c, f"posts/{pid}/lock/"), {"locked": True}, format="json").json()["comments_locked"]
        refused = comment(world["bob"], c, pid)
        assert refused.status_code == 409 and refused.json()["code"] == "comments_locked"
        assert comment(world["admin"], c, pid, "Closing the thread").status_code == 201
        world["admin"].post(hub(c, f"posts/{pid}/lock/"), {"locked": False}, format="json")
        assert comment(world["bob"], c, pid).status_code == 201

    def test_a_removed_post_has_no_comments_endpoint(self, world):
        c = world["community"]
        pid = post(world["alice"], c).json()["id"]
        world["alice"].delete(hub(c, f"posts/{pid}/"))
        assert comment(world["bob"], c, pid).status_code == 404
        assert world["bob"].get(hub(c, f"posts/{pid}/comments/")).status_code == 404


class TestReactions:
    def test_react_replace_and_remove(self, world):
        c = world["community"]
        pid = post(world["alice"], c).json()["id"]
        url = hub(c, f"posts/{pid}/reaction/")
        assert world["bob"].put(url, {"kind": "like"}, format="json").json() == {"counts": {"like": 1}, "total": 1, "mine": "like"}
        assert world["carol"].put(url, {"kind": "celebrate"}, format="json").json()["total"] == 2
        replaced = world["bob"].put(url, {"kind": "insightful"}, format="json").json()
        assert replaced["counts"] == {"celebrate": 1, "insightful": 1} and replaced["mine"] == "insightful"
        assert world["bob"].delete(url).json() == {"counts": {"celebrate": 1}, "total": 1, "mine": None}
        who = world["alice"].get(url).json()
        assert [r["user"]["full_name"] for r in who] == ["Carol"] and who[0]["kind"] == "celebrate"
        assert world["bob"].put(url, {"kind": "bogus"}, format="json").status_code == 400

    def test_the_author_is_told_once_however_often_the_reaction_changes(self, world):
        c = world["community"]
        pid = post(world["alice"], c).json()["id"]
        url = hub(c, f"posts/{pid}/reaction/")
        for kind in ("like", "love", "like"):
            world["bob"].put(url, {"kind": kind}, format="json")
        world["bob"].delete(url)
        world["bob"].put(url, {"kind": "like"}, format="json")
        assert kinds_of(world["users"]["Alice"]).count("community_reaction") == 1
        world["carol"].put(url, {"kind": "like"}, format="json")
        assert kinds_of(world["users"]["Alice"]).count("community_reaction") == 2

    def test_reacting_to_your_own_post_notifies_nobody(self, world):
        c = world["community"]
        pid = post(world["alice"], c).json()["id"]
        world["alice"].put(hub(c, f"posts/{pid}/reaction/"), {"kind": "like"}, format="json")
        assert kinds_of(world["users"]["Alice"]) == []

    def test_comment_reactions(self, world):
        c = world["community"]
        pid = post(world["alice"], c).json()["id"]
        cid = comment(world["bob"], c, pid).json()["id"]
        assert world["alice"].put(hub(c, f"comments/{cid}/reaction/"), {"kind": "love"}, format="json").json()["counts"] == {"love": 1}
        thread = world["alice"].get(hub(c, f"posts/{pid}/comments/")).json()["results"]
        assert thread[0]["reactions"]["mine"] == "love"

    def test_one_reaction_per_person_per_target_is_enforced_by_the_database(self, world):
        from django.db import IntegrityError, transaction

        from ..models import Reaction

        pid = post(world["alice"], world["community"]).json()["id"]
        Reaction.objects.create(post_id=pid, user=world["users"]["Bob"], kind="like")
        with pytest.raises(IntegrityError), transaction.atomic():
            Reaction.objects.create(post_id=pid, user=world["users"]["Bob"], kind="love")


class TestChat:
    def send(self, client, community, body="hello", **extra):
        return client.post(hub(community, "chat/"), {"body": body, **extra}, format="json")

    def test_send_and_read_history_oldest_to_newest(self, world):
        c = world["community"]
        for i in range(3):
            assert self.send(world["alice"], c, f"m{i}").status_code == 201
        body = world["bob"].get(hub(c, "chat/")).json()
        assert [m["body"] for m in body["results"]] == ["m0", "m1", "m2"] and body["has_more"] is False
        assert body["results"][0]["sender"]["full_name"] == "Alice"

    def test_history_pages_backwards_with_before(self, world, settings):
        settings.COMMUNITY_CHAT_PAGE = 2
        c = world["community"]
        for i in range(5):
            self.send(world["alice"], c, f"m{i}")
        first = world["bob"].get(hub(c, "chat/")).json()
        assert [m["body"] for m in first["results"]] == ["m3", "m4"] and first["has_more"]
        second = world["bob"].get(hub(c, "chat/"), {"before": first["results"][0]["id"]}).json()
        assert [m["body"] for m in second["results"]] == ["m1", "m2"] and second["has_more"]
        third = world["bob"].get(hub(c, "chat/"), {"before": second["results"][0]["id"]}).json()
        assert [m["body"] for m in third["results"]] == ["m0"] and not third["has_more"]
        assert world["bob"].get(hub(c, "chat/"), {"before": "00000000-0000-0000-0000-000000000000"}).status_code == 404
        assert world["bob"].get(hub(c, "chat/"), {"limit": "abc"}).status_code == 404

    def test_search_the_chat(self, world):
        c = world["community"]
        self.send(world["alice"], c, "Who wants to practise interviews?")
        self.send(world["bob"], c, "Lunch anyone?")
        assert [m["body"] for m in world["carol"].get(hub(c, "chat/"), {"q": "interview"}).json()["results"]] == ["Who wants to practise interviews?"]

    def test_unread_counts_and_marking_read(self, world):
        c = world["community"]
        self.send(world["alice"], c, "one")
        self.send(world["alice"], c, "two")
        assert world["bob"].get(hub(c, "me/")).json()["unread_chat"] == 2
        assert world["alice"].get(hub(c, "me/")).json()["unread_chat"] == 0  # your own messages are never unread
        assert world["bob"].post(hub(c, "chat/read/")).json()["unread_chat"] == 0
        assert world["bob"].get(hub(c, "me/")).json()["unread_chat"] == 0
        self.send(world["carol"], c, "three")
        assert world["bob"].get(hub(c, "me/")).json()["unread_chat"] == 1

    def test_replies_show_a_preview(self, world):
        c = world["community"]
        first = self.send(world["alice"], c, "Original question").json()
        reply = self.send(world["bob"], c, "My answer", reply_to=first["id"]).json()
        assert reply["reply_to"]["body"] == "Original question" and reply["reply_to"]["sender_name"] == "Alice"
        assert self.send(world["bob"], c, "x", reply_to="00000000-0000-0000-0000-000000000000").status_code == 404

    def test_an_empty_or_oversized_message_is_refused(self, world, settings):
        c = world["community"]
        assert self.send(world["alice"], c, "   ").status_code == 400
        assert self.send(world["alice"], c, "x" * 1001).status_code == 400

    def test_mentions_in_chat_notify(self, world):
        bob = world["users"]["Bob"]
        self.send(world["alice"], world["community"], "hey @Bob", mentions=[str(bob.pk)])
        mention = Notification.objects.get(user=bob, kind="community_mention")
        assert mention.link.endswith("tab=chat") and mention.link.startswith("/candidate/communities/")

    def test_own_delete_and_team_removal(self, world):
        c = world["community"]
        mine = self.send(world["alice"], c, "oops").json()["id"]
        theirs = self.send(world["bob"], c, "spam spam").json()["id"]
        assert world["alice"].delete(hub(c, f"chat/{theirs}/")).status_code == 403
        assert world["alice"].delete(hub(c, f"chat/{mine}/")).status_code == 204
        assert world["alice"].post(hub(c, f"chat/{theirs}/remove/"), {"reason": "x"}, format="json").status_code == 403
        assert world["admin"].post(hub(c, f"chat/{theirs}/remove/"), {"reason": "Spam"}, format="json").status_code == 204
        assert world["carol"].get(hub(c, "chat/")).json()["results"] == []
        assert ChatMessage.objects.get(pk=theirs).status == ContentStatus.REMOVED
        assert "community_content_removed" in kinds_of(world["users"]["Bob"])

    def test_the_team_can_chat_too(self, world):
        sent = self.send(world["admin"], world["community"], "Welcome all").json()
        assert sent["sender"]["role"] == "team"

    def test_other_communities_chats_are_private(self, world, team, make_candidate, auth_client):
        company, users = team
        other = core.create(company, users[MemberRole.ADMIN], {"name": "Other", "description": "d", "mission": "m", "join_mode": "invite_only"})
        member = make_candidate(name="Dana")
        core.add_member(other, member, "invitation")
        self.send(auth_client(member), other, "private words")
        assert world["alice"].get(hub(other, "chat/")).status_code == 404
        assert "private words" not in world["alice"].get(hub(world["community"], "chat/")).content.decode()


class TestDirectoryAndProfiles:
    def test_the_directory_lists_the_team_then_members_without_contact_details(self, world):
        body = world["alice"].get(hub(world["community"], "members/")).json()
        names = [r["full_name"] for r in body["results"]]
        assert names[:2] == sorted(names[:2]) and set(names[2:]) == {"Alice", "Bob", "Carol"}
        assert [r["role"] for r in body["results"]][:2] == ["team", "team"]
        text = str(body)
        assert "@example.com" not in text and "phone" not in text and "+92300" not in text

    def test_search_the_directory(self, world):
        assert [r["full_name"] for r in world["alice"].get(hub(world["community"], "members/"), {"q": "bob"}).json()["results"]] == ["Bob"]

    def test_hiding_from_the_directory(self, world):
        c = world["community"]
        assert world["bob"].patch(hub(c, "me/"), {"show_in_directory": False}, format="json").json()["show_in_directory"] is False
        names = [r["full_name"] for r in world["alice"].get(hub(c, "members/")).json()["results"]]
        assert "Bob" not in names
        bob_id = world["users"]["Bob"].pk
        assert world["alice"].get(hub(c, f"members/{bob_id}/")).status_code == 404
        assert world["admin"].get(hub(c, f"members/{bob_id}/")).status_code == 200  # the team still sees everyone
        assert world["bob"].get(hub(c, f"members/{bob_id}/")).status_code == 200

    def test_the_team_cannot_change_a_members_directory_setting(self, world):
        assert world["admin"].patch(hub(world["community"], "me/"), {"show_in_directory": False}, format="json").status_code == 400

    def test_a_profile_shows_activity_counts_and_no_private_details(self, world):
        c = world["community"]
        post(world["bob"], c)
        pid = post(world["alice"], c).json()["id"]
        comment(world["bob"], c, pid)
        data = world["alice"].get(hub(c, f"members/{world['users']['Bob'].pk}/")).json()
        assert data["full_name"] == "Bob" and data["counts"] == {"posts": 1, "comments": 1} and data["can_message"] is True
        assert "email" not in data and "phone" not in data and "resume" not in str(data)

    def test_a_non_member_has_no_profile(self, world, make_candidate):
        outsider = make_candidate(name="Out")
        assert world["alice"].get(hub(world["community"], f"members/{outsider.pk}/")).status_code == 404

    def test_the_team_profile_has_a_company_label(self, world, team):
        company, users = team
        data = world["alice"].get(hub(world["community"], f"members/{users[MemberRole.ADMIN].pk}/")).json()
        assert data["role"] == "team" and data["label"] == company.name and data["can_message"] is False


class TestRestrictions:
    def restrict(self, world, who="Bob", **body):
        return world["admin"].post(hub(world["community"], f"members/{world['users'][who].pk}/restrict/"), {"reason": "Spamming", **body}, format="json")

    def test_a_restricted_member_can_read_but_not_write(self, world):
        c = world["community"]
        pid = post(world["alice"], c).json()["id"]
        assert self.restrict(world, days=3).status_code == 200
        bob = world["bob"]
        for response in (
            post(bob, c), comment(bob, c, pid), bob.post(hub(c, "chat/"), {"body": "hi"}, format="json"),
            bob.put(hub(c, f"posts/{pid}/reaction/"), {"kind": "like"}, format="json"),
        ):
            assert response.status_code == 403 and response.json()["code"] == "restricted"
            assert "Spamming" in response.json()["detail"] or "restricted" in response.json()["detail"]
        assert bob.get(hub(c, "posts/")).status_code == 200 and bob.get(hub(c, "chat/")).status_code == 200
        me = bob.get(hub(c, "me/")).json()
        assert me["restriction"]["reason"] == "Spamming"
        assert "community_member_restricted" in kinds_of(world["users"]["Bob"])
        assert ActivityEvent.objects.filter(event_type="community.member_restricted").exists()

    def test_a_restricted_member_can_still_delete_their_own_content(self, world):
        c = world["community"]
        pid = post(world["bob"], c).json()["id"]
        self.restrict(world)
        assert world["bob"].delete(hub(c, f"posts/{pid}/")).status_code == 204

    def test_it_ends_by_itself_after_the_days(self, world):
        from datetime import timedelta

        from django.utils import timezone

        from ..models import CommunityMembership

        self.restrict(world, days=1)
        assert post(world["bob"], world["community"]).status_code == 403
        CommunityMembership.objects.filter(user=world["users"]["Bob"]).update(restricted_until=timezone.now() - timedelta(minutes=1))
        assert post(world["bob"], world["community"]).status_code == 201

    def test_unrestricting(self, world):
        self.restrict(world)
        url = hub(world["community"], f"members/{world['users']['Bob'].pk}/unrestrict/")
        assert world["alice"].post(url).status_code == 403
        assert world["admin"].post(url).status_code == 200
        assert post(world["bob"], world["community"]).status_code == 201
        assert world["admin"].post(url).status_code == 400  # no longer restricted
        assert "community_member_unrestricted" in kinds_of(world["users"]["Bob"])

    def test_only_the_team_may_restrict_and_a_reason_is_required(self, world):
        url = hub(world["community"], f"members/{world['users']['Bob'].pk}/restrict/")
        assert world["alice"].post(url, {"reason": "x"}, format="json").status_code == 403
        assert world["admin"].post(url, {}, format="json").status_code == 400
        assert world["admin"].post(url, {"reason": "x", "days": 0}, format="json").status_code == 400
        assert world["admin"].post(url, {"reason": "x", "days": 9999}, format="json").status_code == 400

    def test_restricting_someone_who_is_not_a_member_is_404(self, world, make_candidate):
        outsider = make_candidate(name="Out")
        assert world["admin"].post(hub(world["community"], f"members/{outsider.pk}/restrict/"), {"reason": "x"}, format="json").status_code == 404

    def test_the_team_profile_shows_the_restriction_but_members_do_not(self, world):
        self.restrict(world)
        url = hub(world["community"], f"members/{world['users']['Bob'].pk}/")
        assert world["admin"].get(url).json()["restriction"]["active"] is True
        assert "restriction" not in world["alice"].get(url).json()

    def test_an_archived_community_is_read_only(self, world):
        c = world["community"]
        core.archive(c, None)
        refused = post(world["alice"], c)
        assert refused.status_code == 409 and refused.json()["code"] == "community_archived"
        assert world["alice"].get(hub(c, "posts/")).status_code == 200
        assert world["alice"].get(hub(c, "me/")).json()["read_only"] is True


class TestReportsAndModeration:
    def report(self, client, community, target_type, target_id, reason="This is abusive"):
        return client.post(hub(community, "reports/"), {"target_type": target_type, "target_id": target_id, "reason": reason}, format="json")

    def test_a_member_reports_a_post_and_the_team_sees_it_without_the_reporter(self, world):
        c = world["community"]
        pid = post(world["alice"], c, body="Buy followers now").json()["id"]
        first = self.report(world["bob"], c, "post", pid)
        assert first.status_code == 201
        again = self.report(world["bob"], c, "post", pid)
        assert again.status_code == 200 and again.json()["id"] == first.json()["id"]
        flag = ModerationFlag.objects.get(pk=first.json()["id"])
        assert flag.target_type == FlagTarget.POST and flag.status == FlagStatus.OPEN and flag.reported_by == world["users"]["Bob"]
        listing = world["admin"].get(hub(c, "reports/")).json()["results"]
        assert len(listing) == 1 and listing[0]["target_type"] == "post" and listing[0]["preview"]["text"] == "Buy followers now"
        assert "reported_by" not in str(listing) and "Bob" not in str(listing)
        assert Notification.objects.filter(kind="community_report", payload__flag_id=str(first.json()["id"])).exists()
        assert world["bob"].get(hub(c, "reports/")).status_code == 403

    def test_the_reports_reach_the_platform_admin_queue(self, world, user_factory, auth_client):
        from apps.common.choices import UserRole

        pid = post(world["alice"], world["community"]).json()["id"]
        flag_id = self.report(world["bob"], world["community"], "post", pid).json()["id"]
        admin = auth_client(user_factory(role=UserRole.PLATFORM_ADMIN))
        listing = admin.get("/api/platform-admin/moderation/").json()
        rows = listing["results"] if isinstance(listing, dict) else listing
        assert str(flag_id) in {str(r["id"]) for r in rows}

    def test_reporting_comments_and_messages(self, world):
        c = world["community"]
        pid = post(world["alice"], c).json()["id"]
        cid = comment(world["alice"], c, pid, "bad comment").json()["id"]
        mid = world["alice"].post(hub(c, "chat/"), {"body": "bad message"}, format="json").json()["id"]
        assert self.report(world["bob"], c, "comment", cid).status_code == 201
        assert self.report(world["bob"], c, "message", mid).status_code == 201
        kinds = {r["target_type"] for r in world["hr"].get(hub(c, "reports/")).json()["results"]}
        assert kinds == {"comment", "message"}

    def test_you_cannot_report_your_own_content_or_things_that_do_not_exist(self, world):
        c = world["community"]
        pid = post(world["alice"], c).json()["id"]
        own = self.report(world["alice"], c, "post", pid)
        assert own.status_code == 400 and own.json()["code"] == "own_content"
        assert self.report(world["bob"], c, "post", "00000000-0000-0000-0000-000000000000").status_code == 404
        assert self.report(world["bob"], c, "user", pid).status_code == 400
        assert self.report(world["bob"], c, "post", pid, reason="  ").status_code == 400

    def test_a_report_cannot_reach_into_another_community(self, world, team, make_candidate, auth_client):
        company, users = team
        other = core.create(company, users[MemberRole.ADMIN], {"name": "Other", "description": "d", "mission": "m", "join_mode": "invite_only"})
        dana = make_candidate(name="Dana")
        core.add_member(other, dana, "invitation")
        foreign = post(auth_client(dana), other, body="elsewhere").json()["id"]
        assert self.report(world["bob"], world["community"], "post", foreign).status_code == 404

    def test_removing_reported_content_settles_its_reports(self, world):
        c = world["community"]
        pid = post(world["alice"], c).json()["id"]
        flag_id = self.report(world["bob"], c, "post", pid).json()["id"]
        world["admin"].post(hub(c, f"posts/{pid}/remove/"), {"reason": "Abusive"}, format="json")
        flag = ModerationFlag.objects.get(pk=flag_id)
        assert flag.status == FlagStatus.ACTIONED and flag.action_taken == "removed_post" and "Abusive" in flag.resolution_note
        assert world["admin"].get(hub(c, "reports/")).json()["results"] == []
        settled = world["admin"].get(hub(c, "reports/"), {"status": "actioned"}).json()["results"]
        assert len(settled) == 1 and settled[0]["preview"]["removed"] is True

    def test_deleting_your_own_content_also_settles_reports(self, world):
        c = world["community"]
        cid = comment(world["alice"], c, post(world["alice"], c).json()["id"], "mean").json()["id"]
        flag_id = self.report(world["bob"], c, "comment", cid).json()["id"]
        world["alice"].delete(hub(c, f"comments/{cid}/"))
        assert ModerationFlag.objects.get(pk=flag_id).status == FlagStatus.ACTIONED

    def test_a_platform_admin_can_remove_a_comment_or_message_from_the_queue(self, world, user_factory, auth_client):
        from apps.common.choices import UserRole

        c = world["community"]
        pid = post(world["alice"], c).json()["id"]
        cid = comment(world["alice"], c, pid, "bad").json()["id"]
        mid = world["alice"].post(hub(c, "chat/"), {"body": "bad"}, format="json").json()["id"]
        comment_flag = self.report(world["bob"], c, "comment", cid).json()["id"]
        message_flag = self.report(world["bob"], c, "message", mid).json()["id"]
        admin = auth_client(user_factory(role=UserRole.PLATFORM_ADMIN))
        for flag_id in (comment_flag, message_flag):
            response = admin.post(f"/api/platform-admin/moderation/{flag_id}/resolve/", {"action": "act", "note": "Confirmed"}, format="json")
            assert response.status_code == 200, response.content
        assert PostComment.objects.get(pk=cid).status == ContentStatus.REMOVED
        assert ChatMessage.objects.get(pk=mid).status == ContentStatus.REMOVED
        assert ModerationFlag.objects.get(pk=comment_flag).action_taken == "removed_comment"
        assert ModerationFlag.objects.get(pk=message_flag).action_taken == "removed_message"
