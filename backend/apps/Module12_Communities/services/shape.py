"""What the hub sends to the browser. Rows are built from batches (one query for all the reactions of a page, not one per post)
and never carry an email address, a phone number or a CV."""
from collections import defaultdict

from django.db.models import Count

from apps.common.choices import UserRole

from ..models import OFFICIAL_KINDS, PostResponse, Reaction, ReactionKind
from . import posts as post_service


def file_url(request, field):
    if not field:
        return ""
    url = field.url
    return request.build_absolute_uri(url) if request is not None else url


def person(user, community, request=None):
    """The public face of an author or sender: name, headline, picture and whether they are on the community team."""
    if user is None:
        return {"id": None, "full_name": "Former member", "headline": "", "avatar_url": "", "role": "member", "label": ""}
    if user.role != UserRole.CANDIDATE:
        return {"id": user.pk, "full_name": user.full_name, "headline": "", "avatar_url": "", "role": "team", "label": community.company.name}
    profile = getattr(user, "candidate_profile", None)
    return {
        "id": user.pk, "full_name": user.full_name, "headline": profile.headline if profile else "", "avatar_url": file_url(request, profile.avatar) if profile else "",
        "role": "member", "label": "",
    }  # fmt: skip


def reaction_maps(field, ids, viewer):
    """`(counts, mine)`: `counts[id][kind]` and `mine[id]` for posts (`field="post_id"`) or comments (`field="comment_id"`)."""
    counts = defaultdict(dict)
    rows = Reaction.objects.filter(**{f"{field}__in": ids}).values(field, "kind").annotate(n=Count("id"))
    for row in rows:
        counts[row[field]][row["kind"]] = row["n"]
    mine = dict(Reaction.objects.filter(user=viewer, **{f"{field}__in": ids}).values_list(field, "kind"))
    return counts, mine


def reaction_summary(counts, mine):
    counts = {kind: counts.get(kind, 0) for kind in ReactionKind.values if counts.get(kind)}
    return {"counts": counts, "total": sum(counts.values()), "mine": mine}


def post_rows(actor, posts, request=None):
    """One enriched row per post (the posts need `author__candidate_profile` loaded and a `comment_count` annotation)."""
    posts = list(posts)
    ids = [p.pk for p in posts]
    counts, mine = reaction_maps("post_id", ids, actor.user)
    interested, responded = {}, set()
    if ids:
        if actor.is_team:
            interested = {row["post_id"]: row["n"] for row in PostResponse.objects.filter(post_id__in=ids).values("post_id").annotate(n=Count("id"))}
        else:
            responded = set(PostResponse.objects.filter(post_id__in=ids, user=actor.user).values_list("post_id", flat=True))
    rows = []
    for post in posts:
        mine_author = post.author_id == actor.user.pk
        rows.append({
            "id": post.pk, "community_id": post.community_id, "kind": post.kind, "official": post.kind in OFFICIAL_KINDS, "title": post.title, "body": post.body,
            "link_url": post.link_url, "image_url": file_url(request, post.image), "job_id": post.job_id, "apply_url": post.apply_url, "closes_at": post.closes_at,
            "closed": post_service.is_closed(post), "status": post.status, "is_pinned": post.is_pinned, "comments_locked": post.comments_locked,
            "author": person(post.author, actor.community, request), "mentions": post.mentions, "created_at": post.created_at, "edited_at": post.edited_at,
            "comment_count": getattr(post, "comment_count", 0), "reactions": reaction_summary(counts.get(post.pk, {}), mine.get(post.pk)),
            "responded": post.pk in responded, "interested_count": interested.get(post.pk) if actor.is_team else None,
            "permissions": {"can_edit": mine_author and post.status == "published", "can_delete": mine_author, "can_remove": actor.is_team and not mine_author, "can_pin": actor.is_team},
        })  # fmt: skip
    return rows


def comment_row(comment, actor, request, counts, mine, replies=()):
    """A comment with its replies. A removed comment that still has replies is shown as a notice so the thread keeps its shape."""
    removed = comment.status == "removed"
    by_author = comment.removed_by_id is not None and comment.removed_by_id == comment.author_id
    mine_author = comment.author_id == actor.user.pk
    return {
        "id": comment.pk, "post_id": comment.post_id, "parent_id": comment.parent_id, "status": comment.status,
        "author": None if removed else person(comment.author, actor.community, request),
        "body": "" if removed else comment.body, "mentions": [] if removed else comment.mentions,
        "reply_to": None if removed or comment.reply_to is None else {"id": comment.reply_to_id, "full_name": comment.reply_to.full_name},
        "removed_notice": ("Removed by its author." if by_author else "Removed by a moderator.") if removed else "",
        "created_at": comment.created_at, "edited_at": comment.edited_at,
        "reactions": reaction_summary(counts.get(comment.pk, {}), mine.get(comment.pk)),
        "permissions": {"can_edit": mine_author and not removed, "can_delete": mine_author and not removed, "can_remove": actor.is_team and not mine_author and not removed},
        "replies": list(replies),
    }  # fmt: skip


def chat_row(message, actor_community, request=None, reply=None):
    return {
        "id": message.pk, "community_id": message.community_id, "sender": person(message.sender, actor_community, request), "body": message.body,
        "mentions": message.mentions, "created_at": message.created_at,
        "reply_to": reply,
    }  # fmt: skip


def reply_preview(message, community, request=None):
    if message is None or message.status != "visible":
        return None
    return {"id": message.pk, "body": message.body[:140], "sender_name": person(message.sender, community, request)["full_name"]}
