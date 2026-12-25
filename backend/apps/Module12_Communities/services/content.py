"""Posts, comments and reactions of a community hub (Community 2.0). Members post discussions, questions, resources and images;
only the community team posts jobs, internships, events and announcements. Everything a member can do is refused while they are
restricted or the community is archived, and the team can remove anything with a reason."""
import uuid

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import NotFound

from apps.common.errors import ApiError
from apps.Module5_Foundation.events import log_event
from apps.Module5_Foundation.models import Notification
from apps.Module5_Foundation.notifications import notify

from ..models import MEMBER_KINDS, OFFICIAL_KINDS, CommunityPost, ContentStatus, NotifyState, PostComment, PostKind, PostStatus, Reaction
from . import flags, live, mentions, posts, shape
from .actors import participant_ids

SNIPPET = 160


def _snippet(text):
    text = " ".join((text or "").split())
    return text if len(text) <= SNIPPET else text[: SNIPPET - 1] + "…"


# --- Posts -------------------------------------------------------------------------------------------------------
def queryset(community):
    return (
        CommunityPost.objects.filter(community=community)
        .select_related("author__candidate_profile", "community__company")
        .annotate(comment_count=Count("comments", filter=Q(comments__status=ContentStatus.VISIBLE), distinct=True))
    )


def find_post(actor, post_id):
    """A published post of this community, or NotFound (removed and archived posts are gone for everybody here)."""
    post = queryset(actor.community).filter(pk=post_id, status=PostStatus.PUBLISHED).first()
    if post is None:
        raise NotFound("Post not found.")
    return post


def _flag(name):
    return ApiError(f"Unknown {name}.", "invalid_filter", 400)


def feed(actor, params):
    """The feed: pinned posts first, then newest (or most talked about), with search and filters."""
    rows = queryset(actor.community).filter(status=PostStatus.PUBLISHED)
    q = (params.get("q") or "").strip()
    if q:
        rows = rows.filter(Q(title__icontains=q) | Q(body__icontains=q) | Q(author__full_name__icontains=q))
    if params.get("kind"):
        kinds = [k.strip() for k in params["kind"].split(",") if k.strip()]
        if any(k not in PostKind.values for k in kinds):
            raise _flag("kind")
        rows = rows.filter(kind__in=kinds)
    author = params.get("author")
    if author:
        try:
            rows = rows.filter(author=actor.user if author == "me" else uuid.UUID(author))
        except ValueError:
            raise _flag("author") from None
    flag = (params.get("pinned") or "").lower()
    if flag == "true":
        rows = rows.filter(is_pinned=True)
    flag = (params.get("official") or "").lower()
    if flag in ("true", "false"):
        rows = rows.filter(kind__in=OFFICIAL_KINDS) if flag == "true" else rows.exclude(kind__in=OFFICIAL_KINDS)
    if (params.get("unanswered") or "").lower() == "true":
        rows = rows.filter(kind=PostKind.QUESTION, comment_count=0)
    sort = params.get("sort") or "recent"
    if sort == "popular":
        rows = rows.annotate(reaction_total=Count("reactions", distinct=True)).order_by("-is_pinned", "-comment_count", "-reaction_total", "-created_at", "-id")
    elif sort == "recent":
        rows = rows.order_by("-is_pinned", "-created_at", "-id")
    else:
        raise _flag("sort")
    return rows


def validate_shape(kind, title, body, link_url, has_image):
    """What each kind needs: a question and a resource need a title, a resource a link, an image an image, a discussion some text."""
    errors = {}
    if kind in OFFICIAL_KINDS or kind in (PostKind.QUESTION, PostKind.RESOURCE):
        if not title.strip():
            errors["title"] = ["Enter a title."]
    if kind in OFFICIAL_KINDS and not body.strip():
        errors["body"] = ["Write the details."]
    if kind == PostKind.TEXT and not (title.strip() or body.strip()):
        errors["body"] = ["Write something to share."]
    if kind == PostKind.RESOURCE and not link_url:
        errors["link_url"] = ["Add the link you are sharing."]
    if kind == PostKind.IMAGE and not has_image:
        errors["image"] = ["Choose an image."]
    if errors:
        raise serializers.ValidationError(errors)


def create_post(actor, data):
    actor.ensure_can_write()
    kind = data["kind"]
    official = kind in OFFICIAL_KINDS
    if official and not actor.is_team:
        raise ApiError("Only the community team can post jobs, internships, events and announcements.", "official_only", 403)
    validate_shape(kind, data.get("title", ""), data.get("body", ""), data.get("link_url", ""), bool(data.get("image")))
    people = mentions.resolve(actor.community, data.get("mentions"))
    notify_members = bool(data.get("notify_members")) and actor.is_team and official
    with transaction.atomic():
        post = CommunityPost.objects.create(
            community=actor.community, author=actor.user, kind=kind, title=data.get("title", "").strip(), body=data.get("body", "").strip(), link_url=data.get("link_url", ""),
            image=data.get("image") or "", job=data.get("job") if official else None, apply_url=data.get("apply_url", "") if official else "",
            closes_at=data.get("closes_at") if official else None, mentions=people, notify_state=NotifyState.PENDING if notify_members else NotifyState.NONE,
        )  # fmt: skip
        if official:
            log_event("community.post_created", actor=actor.user, company=actor.community.company_id, target=post, summary="Community post created", metadata={"kind": kind})
        if notify_members:
            posts.queue_batch(post.pk)
        mentions.notify_mentions(actor.community, actor.user, people, f"{actor.community.name}", _snippet(post.title or post.body), post_id=post.pk)
        live.publish(live.community_group(actor.community.pk), "post.created", {"community_id": actor.community.pk, "post_id": post.pk, "kind": kind, "author_id": actor.user.pk})
    return queryset(actor.community).get(pk=post.pk)


def edit_post(actor, post, data):
    """Only the author, and only a published post. The kind never changes."""
    if post.author_id != actor.user.pk:
        raise ApiError("You can only edit your own posts.", "not_author", 403)
    actor.ensure_can_write()
    title = data.get("title", post.title)
    body = data.get("body", post.body)
    link_url = data.get("link_url", post.link_url)
    validate_shape(post.kind, title, body, link_url, bool(post.image))
    people = mentions.resolve(actor.community, data["mentions"]) if "mentions" in data else post.mentions
    with transaction.atomic():
        CommunityPost.objects.filter(pk=post.pk).update(title=title.strip(), body=body.strip(), link_url=link_url if post.kind == PostKind.RESOURCE else "", mentions=people, edited_at=timezone.now())
        fresh = [p for p in people if p["id"] not in {m["id"] for m in post.mentions}]
        mentions.notify_mentions(actor.community, actor.user, fresh, f"{actor.community.name}", _snippet(title or body), post_id=post.pk)
    return queryset(actor.community).get(pk=post.pk)


def _take_down(post, by, reason, community):
    """Mark a post removed (and unpin it). The row stays: it is the audit trail."""
    CommunityPost.objects.filter(pk=post.pk).update(status=PostStatus.REMOVED, removed_by=by, removed_reason=reason[:500], removed_at=timezone.now(), is_pinned=False, pinned_at=None)
    live.publish(live.community_group(community.pk), "post.removed", {"community_id": community.pk, "post_id": post.pk})


def delete_post(actor, post):
    """The author takes their own post down (allowed even while restricted)."""
    if post.author_id != actor.user.pk:
        raise ApiError("You can only delete your own posts.", "not_author", 403)
    with transaction.atomic():
        _take_down(post, actor.user, "Deleted by the author.", actor.community)
        flags.close_for("community_post", post.pk, actor.user, "The author deleted it.", "removed_post")


def remove_post(actor, post, reason):
    actor.ensure_team()
    with transaction.atomic():
        _take_down(post, actor.user, reason, actor.community)
        flags.close_for("community_post", post.pk, actor.user, f"Removed by the community team: {reason}", "removed_post")
        if post.author_id and post.author_id != actor.user.pk:
            notify(post.author, "community_content_removed", f"A moderator removed your post in {actor.community.name}", reason[:500], link=mentions.hub_link(actor.community, team=False), payload={"community_id": str(actor.community.pk)})
        log_event("community.post_removed", actor=actor.user, company=actor.community.company_id, target=post, summary="Community post removed")


def set_pinned(actor, post, pinned):
    actor.ensure_team()
    with transaction.atomic():
        if pinned and not post.is_pinned:
            held = CommunityPost.objects.select_for_update().filter(community=actor.community, status=PostStatus.PUBLISHED, is_pinned=True).count()
            if held >= settings.COMMUNITY_MAX_PINNED:
                raise ApiError(f"You can pin at most {settings.COMMUNITY_MAX_PINNED} posts. Unpin one first.", "pin_limit", 409)
        CommunityPost.objects.filter(pk=post.pk).update(is_pinned=pinned, pinned_at=timezone.now() if pinned else None, pinned_by=actor.user if pinned else None)
        log_event("community.post_pinned", actor=actor.user, company=actor.community.company_id, target=post, summary="Post pinned" if pinned else "Post unpinned")
    return queryset(actor.community).get(pk=post.pk)


def set_comments_locked(actor, post, locked):
    actor.ensure_team()
    CommunityPost.objects.filter(pk=post.pk).update(comments_locked=locked)
    return queryset(actor.community).get(pk=post.pk)


# --- Comments ----------------------------------------------------------------------------------------------------
def thread_queryset(post):
    """Top-level comments: the visible ones, and removed ones that still have visible replies (shown as a notice)."""
    keep = Q(status=ContentStatus.VISIBLE) | Q(status=ContentStatus.REMOVED, replies__status=ContentStatus.VISIBLE)
    return PostComment.objects.filter(post=post, parent=None).filter(keep).distinct().select_related("author__candidate_profile", "reply_to").order_by("created_at", "id")


def thread_rows(actor, top_comments, request=None):
    """Build the rows for one page of top-level comments, each with all its visible replies."""
    top = list(top_comments)
    replies = list(PostComment.objects.filter(parent__in=top, status=ContentStatus.VISIBLE).select_related("author__candidate_profile", "reply_to").order_by("created_at", "id"))
    counts, mine = shape.reaction_maps("comment_id", [c.pk for c in top + replies], actor.user)
    nested = {}
    for reply in replies:
        nested.setdefault(reply.parent_id, []).append(shape.comment_row(reply, actor, request, counts, mine))
    return [shape.comment_row(c, actor, request, counts, mine, nested.get(c.pk, [])) for c in top]


def find_comment(actor, comment_id):
    comment = PostComment.objects.select_related("post", "author__candidate_profile", "reply_to").filter(pk=comment_id, post__community=actor.community, post__status=PostStatus.PUBLISHED).first()
    if comment is None or comment.status != ContentStatus.VISIBLE:
        raise NotFound("Comment not found.")
    return comment


def create_comment(actor, post, data):
    actor.ensure_can_write()
    if post.comments_locked and not actor.is_team:
        raise ApiError("Comments on this post are closed.", "comments_locked", 409)
    parent, reply_to_user = None, None
    if data.get("parent_id"):
        found = PostComment.objects.select_related("author").filter(pk=data["parent_id"], post=post, status=ContentStatus.VISIBLE).first()
        if found is None:
            raise NotFound("Comment not found.")
        # One level of threading: a reply to a reply sits under the same top-level comment and says who it answers.
        parent = found.parent if found.parent_id else found
        reply_to_user = found.author
    people = mentions.resolve(actor.community, data.get("mentions"))
    with transaction.atomic():
        comment = PostComment.objects.create(post=post, author=actor.user, parent=parent, reply_to=reply_to_user, body=data["body"].strip(), mentions=people)
        _notify_comment(actor, post, comment, parent, reply_to_user, people)
        live.publish(live.community_group(actor.community.pk), "comment.created", {"community_id": actor.community.pk, "post_id": post.pk, "comment_id": comment.pk, "parent_id": parent.pk if parent else None})
    return comment


def _notify_comment(actor, post, comment, parent, reply_to_user, people):
    """One notice per person per comment, the most specific reason winning: a reply to you beats a comment on your post beats a mention."""
    reasons = {}
    for person in people:
        reasons[person["id"]] = "mention"
    if post.author_id:
        reasons[str(post.author_id)] = "comment"
    if parent is not None:
        for user in (parent.author, reply_to_user):
            if user is not None:
                reasons[str(user.pk)] = "reply"
    reasons.pop(str(actor.user.pk), None)
    name, community = actor.user.full_name, actor.community
    titles = {
        "reply": ("community_reply", f"{name} replied to your comment in {community.name}"),
        "comment": ("community_comment", f"{name} commented on your post in {community.name}"),
        "mention": ("community_mention", f"{name} mentioned you in a comment in {community.name}"),
    }
    for reason, (kind, title) in titles.items():
        ids = [uid for uid, why in reasons.items() if why == reason]
        if ids:
            mentions.notify_people(community, ids, kind, title, _snippet(comment.body), post_id=post.pk, payload={"post_id": str(post.pk), "comment_id": str(comment.pk)})


def edit_comment(actor, comment, body, mention_ids):
    if comment.author_id != actor.user.pk:
        raise ApiError("You can only edit your own comments.", "not_author", 403)
    actor.ensure_can_write()
    people = mentions.resolve(actor.community, mention_ids) if mention_ids is not None else comment.mentions
    fresh = [p for p in people if p["id"] not in {m["id"] for m in comment.mentions}]
    with transaction.atomic():
        PostComment.objects.filter(pk=comment.pk).update(body=body.strip(), mentions=people, edited_at=timezone.now())
        mentions.notify_mentions(actor.community, actor.user, fresh, "a comment", _snippet(body), post_id=comment.post_id)
    return PostComment.objects.select_related("author__candidate_profile", "reply_to").get(pk=comment.pk)


def _comment_down(comment, by, reason):
    PostComment.objects.filter(pk=comment.pk).update(status=ContentStatus.REMOVED, removed_by=by, removed_reason=reason[:500], removed_at=timezone.now())


def delete_comment(actor, comment):
    if comment.author_id != actor.user.pk:
        raise ApiError("You can only delete your own comments.", "not_author", 403)
    with transaction.atomic():
        _comment_down(comment, actor.user, "Deleted by the author.")
        flags.close_for("community_comment", comment.pk, actor.user, "The author deleted it.", "removed_comment")


def remove_comment(actor, comment, reason):
    actor.ensure_team()
    with transaction.atomic():
        _comment_down(comment, actor.user, reason)
        flags.close_for("community_comment", comment.pk, actor.user, f"Removed by the community team: {reason}", "removed_comment")
        if comment.author_id and comment.author_id != actor.user.pk:
            notify(comment.author, "community_content_removed", f"A moderator removed your comment in {actor.community.name}", reason[:500], link=mentions.hub_link(actor.community, team=False, post_id=comment.post_id), payload={"community_id": str(actor.community.pk)})
        log_event("community.comment_removed", actor=actor.user, company=actor.community.company_id, target=comment, summary="Community comment removed")


# --- Reactions ---------------------------------------------------------------------------------------------------
def _target_filter(target):
    return {"post": target} if isinstance(target, CommunityPost) else {"comment": target}


def summary_for(actor, target):
    field = "post_id" if isinstance(target, CommunityPost) else "comment_id"
    counts, mine = shape.reaction_maps(field, [target.pk], actor.user)
    return shape.reaction_summary(counts.get(target.pk, {}), mine.get(target.pk))


def react(actor, target, kind):
    """Set my reaction (a second one replaces the first). The author is told once, however often someone changes their mind."""
    actor.ensure_can_write()
    created = False
    with transaction.atomic():
        existing = Reaction.objects.select_for_update().filter(user=actor.user, **_target_filter(target)).first()
        if existing is None:
            try:
                with transaction.atomic():
                    Reaction.objects.create(user=actor.user, kind=kind, **_target_filter(target))
                created = True
            except IntegrityError:
                Reaction.objects.filter(user=actor.user, **_target_filter(target)).update(kind=kind)
        elif existing.kind != kind:
            Reaction.objects.filter(pk=existing.pk).update(kind=kind)
        if created and target.author_id and target.author_id != actor.user.pk:
            post_id = target.pk if isinstance(target, CommunityPost) else target.post_id
            marker = str(target.pk)
            seen = Notification.objects.filter(user_id=target.author_id, kind="community_reaction", payload__target=marker, payload__by=str(actor.user.pk)).exists()
            if not seen:
                what = "your post" if isinstance(target, CommunityPost) else "your comment"
                mentions.notify_people(actor.community, [target.author_id], "community_reaction", f"{actor.user.full_name} reacted to {what} in {actor.community.name}", "", post_id=post_id, payload={"target": marker, "by": str(actor.user.pk)})
    return summary_for(actor, target)


def unreact(actor, target):
    actor.ensure_can_write()
    Reaction.objects.filter(user=actor.user, **_target_filter(target)).delete()
    return summary_for(actor, target)


def reactors(target):
    rows = Reaction.objects.filter(**_target_filter(target)).select_related("user").order_by("-created_at")
    return rows


def audience(actor):
    return participant_ids(actor.community)
