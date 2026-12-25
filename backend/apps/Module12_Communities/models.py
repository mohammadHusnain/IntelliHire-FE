import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower

from apps.common.constraints import enum_check
from apps.common.storage import RandomUploadPath
from apps.common.validators import validate_profile_image


class JoinMode(models.TextChoices):
    REQUEST = "request", "Request to join"
    INVITE_ONLY = "invite_only", "Invite only"


class CommunityStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    ARCHIVED = "archived", "Archived"
    REMOVED = "removed", "Removed"


class SkillMode(models.TextChoices):
    ALL = "all", "All of the skills"
    ANY = "any", "Any of the skills"


class Community(models.Model):
    """A company's private talent pool (FR-64)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    company = models.ForeignKey("companies.Company", on_delete=models.PROTECT, related_name="communities")
    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=170, unique=True)
    description = models.TextField()
    mission = models.CharField(max_length=500)
    join_mode = models.CharField(max_length=12, choices=JoinMode.choices, default=JoinMode.REQUEST)
    # An empty filter means "no restriction" for that field (FR-65).
    filter_universities = models.JSONField(default=list, blank=True)
    filter_degrees = models.JSONField(default=list, blank=True)
    filter_grad_year_from = models.PositiveSmallIntegerField(null=True, blank=True)
    filter_grad_year_to = models.PositiveSmallIntegerField(null=True, blank=True)
    filter_skills = models.JSONField(default=list, blank=True)
    filter_skill_mode = models.CharField(max_length=3, choices=SkillMode.choices, default=SkillMode.ANY)
    status = models.CharField(max_length=10, choices=CommunityStatus.choices, default=CommunityStatus.ACTIVE)
    removed_reason = models.CharField(max_length=500, blank=True)
    member_count = models.PositiveIntegerField(default=0)  # cached; changed in the same transaction as every membership change
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "communities"
        indexes = [models.Index(fields=["status", "join_mode"], name="community_discovery_idx")]
        constraints = [
            models.UniqueConstraint(Lower("name"), "company", name="community_name_unique_per_company"),
            enum_check("join_mode", JoinMode, "community_join_mode_valid"),
            enum_check("status", CommunityStatus, "community_status_valid"),
            enum_check("filter_skill_mode", SkillMode, "community_skill_mode_valid"),
            models.CheckConstraint(
                condition=Q(filter_grad_year_from__isnull=True) | Q(filter_grad_year_to__isnull=True) | Q(filter_grad_year_from__lte=models.F("filter_grad_year_to")),
                name="community_grad_years_in_order",
            ),
        ]

    def __str__(self):
        return self.name


class MembershipStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    REMOVED = "removed", "Removed"
    LEFT = "left", "Left"


class MembershipSource(models.TextChoices):
    INVITATION = "invitation", "Invitation"
    REQUEST = "request", "Request"


class CommunityMembership(models.Model):
    community = models.ForeignKey(Community, on_delete=models.CASCADE, related_name="memberships")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="community_memberships")
    status = models.CharField(max_length=10, choices=MembershipStatus.choices, default=MembershipStatus.ACTIVE)
    source = models.CharField(max_length=12, choices=MembershipSource.choices)
    joined_at = models.DateTimeField(auto_now_add=True)
    removed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    removed_at = models.DateTimeField(null=True, blank=True)
    removed_reason = models.CharField(max_length=500, blank=True)
    # Community 2.0: a member can hide from the member directory, and the community team can restrict them (no posting,
    # commenting or chatting; reading stays). `restricted_at` set with no `restricted_until` means until lifted.
    show_in_directory = models.BooleanField(default=True)
    restricted_at = models.DateTimeField(null=True, blank=True)
    restricted_until = models.DateTimeField(null=True, blank=True)
    restricted_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    restriction_reason = models.CharField(max_length=500, blank=True)

    class Meta:
        indexes = [models.Index(fields=["community", "status"], name="cmember_comm_status_idx")]
        constraints = [
            models.UniqueConstraint(fields=["community", "user"], name="membership_one_per_user"),
            enum_check("status", MembershipStatus, "membership_status_valid"),
            enum_check("source", MembershipSource, "membership_source_valid"),
            models.CheckConstraint(condition=Q(restricted_until__isnull=True) | Q(restricted_at__isnull=False), name="membership_until_needs_restriction"),
        ]

    @property
    def is_restricted(self):
        from django.utils import timezone

        return bool(self.restricted_at and (self.restricted_until is None or self.restricted_until > timezone.now()))


class InvitationStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    ACCEPTED = "accepted", "Accepted"
    DECLINED = "declined", "Declined"
    EXPIRED = "expired", "Expired"
    REVOKED = "revoked", "Revoked"


class CommunityInvitation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    community = models.ForeignKey(Community, on_delete=models.CASCADE, related_name="invitations")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="community_invitations")
    invited_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+")
    message = models.CharField(max_length=500, blank=True)
    status = models.CharField(max_length=10, choices=InvitationStatus.choices, default=InvitationStatus.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=["status", "expires_at"], name="cinvite_status_expiry_idx")]
        constraints = [
            models.UniqueConstraint(fields=["community", "user"], condition=Q(status="pending"), name="cinvitation_one_pending"),
            enum_check("status", InvitationStatus, "cinvitation_status_valid"),
        ]


class RequestStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"
    AUTO_REJECTED = "auto_rejected", "Did not meet the requirements"


class CommunityJoinRequest(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    community = models.ForeignKey(Community, on_delete=models.CASCADE, related_name="join_requests")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="community_join_requests")
    message = models.CharField(max_length=500, blank=True)
    status = models.CharField(max_length=14, choices=RequestStatus.choices, default=RequestStatus.PENDING)
    eligibility = models.JSONField(default=dict, blank=True)  # snapshot of the filter check, with reasons
    created_at = models.DateTimeField(auto_now_add=True)
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    decision_reason = models.CharField(max_length=500, blank=True)

    class Meta:
        indexes = [models.Index(fields=["community", "status"], name="cjoinreq_comm_status_idx")]
        constraints = [
            models.UniqueConstraint(fields=["community", "user"], condition=Q(status="pending"), name="cjoinrequest_one_pending"),
            enum_check("status", RequestStatus, "cjoinrequest_status_valid"),
        ]


class PostKind(models.TextChoices):
    INTERNSHIP = "internship", "Internship"
    JOB = "job", "Job"
    EVENT = "event", "Event"
    ANNOUNCEMENT = "announcement", "Announcement"
    # Community 2.0: what members can post themselves.
    TEXT = "text", "Discussion"
    QUESTION = "question", "Question"
    RESOURCE = "resource", "Resource"
    IMAGE = "image", "Image"


# Official posts (jobs, internships, events, announcements) come from the community team only; members post the rest.
OFFICIAL_KINDS = (PostKind.INTERNSHIP, PostKind.JOB, PostKind.EVENT, PostKind.ANNOUNCEMENT)
MEMBER_KINDS = (PostKind.TEXT, PostKind.QUESTION, PostKind.RESOURCE, PostKind.IMAGE)


class PostStatus(models.TextChoices):
    PUBLISHED = "published", "Published"
    ARCHIVED = "archived", "Archived"
    REMOVED = "removed", "Removed"  # by its author or by moderation; the row stays for the audit trail


class NotifyState(models.TextChoices):
    NONE = "none", "Not requested"
    PENDING = "pending", "In progress"
    DONE = "done", "Done"


class CommunityPost(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    community = models.ForeignKey(Community, on_delete=models.CASCADE, related_name="posts")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+")
    kind = models.CharField(max_length=14, choices=PostKind.choices)
    title = models.CharField(max_length=200, blank=True)  # a member's discussion post can be title-less
    body = models.TextField(blank=True)
    job = models.ForeignKey("jobs.JobPosting", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    apply_url = models.URLField(max_length=500, blank=True)
    closes_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=10, choices=PostStatus.choices, default=PostStatus.PUBLISHED)
    created_at = models.DateTimeField(auto_now_add=True)
    # Notifying members is background work that survives a restart: the row says how far it got.
    notify_state = models.CharField(max_length=8, choices=NotifyState.choices, default=NotifyState.NONE)
    notify_cursor = models.PositiveIntegerField(default=0)
    # Community 2.0
    link_url = models.URLField(max_length=500, blank=True)  # a shared resource
    image = models.ImageField(upload_to=RandomUploadPath("community"), blank=True, validators=[validate_profile_image])
    mentions = models.JSONField(default=list, blank=True)  # [{"id", "name"}], validated against the community when written
    is_pinned = models.BooleanField(default=False)
    pinned_at = models.DateTimeField(null=True, blank=True)
    pinned_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    comments_locked = models.BooleanField(default=False)
    edited_at = models.DateTimeField(null=True, blank=True)
    removed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    removed_reason = models.CharField(max_length=500, blank=True)
    removed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["community", "status", "-created_at"], name="cpost_feed_idx"),
            models.Index(fields=["notify_state"], name="cpost_notify_idx"),
            models.Index(fields=["community", "status", "is_pinned", "-created_at"], name="cpost_hub_idx"),
        ]
        constraints = [enum_check("kind", PostKind, "cpost_kind_valid"), enum_check("status", PostStatus, "cpost_status_valid"), enum_check("notify_state", NotifyState, "cpost_notify_valid")]


class PostResponse(models.Model):
    post = models.ForeignKey(CommunityPost, on_delete=models.CASCADE, related_name="responses")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    message = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["post", "user"], name="postresponse_one_per_user")]


# --- Community 2.0: comments, reactions, group chat, direct messages ------------------------------------------------
class ContentStatus(models.TextChoices):
    VISIBLE = "visible", "Visible"
    REMOVED = "removed", "Removed"


class PostComment(models.Model):
    """A comment on a post. Replies hang off a top-level comment (one level deep): a reply to a reply is stored under the same
    top-level comment and says who it answers in `reply_to`."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    post = models.ForeignKey(CommunityPost, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+")
    parent = models.ForeignKey("self", on_delete=models.CASCADE, null=True, blank=True, related_name="replies")
    reply_to = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    body = models.TextField()
    mentions = models.JSONField(default=list, blank=True)
    status = models.CharField(max_length=8, choices=ContentStatus.choices, default=ContentStatus.VISIBLE)
    removed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    removed_reason = models.CharField(max_length=500, blank=True)
    removed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    edited_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["post", "status", "created_at"], name="ccomment_post_idx"), models.Index(fields=["parent", "created_at"], name="ccomment_parent_idx")]
        constraints = [enum_check("status", ContentStatus, "ccomment_status_valid")]


class ReactionKind(models.TextChoices):
    LIKE = "like", "Like"
    LOVE = "love", "Love"
    CELEBRATE = "celebrate", "Celebrate"
    INSIGHTFUL = "insightful", "Insightful"
    CURIOUS = "curious", "Curious"


class Reaction(models.Model):
    """One reaction per person on a post or on a comment; choosing another kind replaces it."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    post = models.ForeignKey(CommunityPost, on_delete=models.CASCADE, null=True, blank=True, related_name="reactions")
    comment = models.ForeignKey(PostComment, on_delete=models.CASCADE, null=True, blank=True, related_name="reactions")
    kind = models.CharField(max_length=10, choices=ReactionKind.choices)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            enum_check("kind", ReactionKind, "reaction_kind_valid"),
            models.CheckConstraint(
                condition=(Q(post__isnull=False) & Q(comment__isnull=True)) | (Q(post__isnull=True) & Q(comment__isnull=False)), name="reaction_one_target"
            ),
            models.UniqueConstraint(fields=["user", "post"], condition=Q(post__isnull=False), name="reaction_one_per_post"),
            models.UniqueConstraint(fields=["user", "comment"], condition=Q(comment__isnull=False), name="reaction_one_per_comment"),
        ]


class ChatMessage(models.Model):
    """A message in a community's group chat (one room per community)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    community = models.ForeignKey(Community, on_delete=models.CASCADE, related_name="chat_messages")
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+")
    body = models.TextField()
    mentions = models.JSONField(default=list, blank=True)
    reply_to = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    status = models.CharField(max_length=8, choices=ContentStatus.choices, default=ContentStatus.VISIBLE)
    removed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    removed_reason = models.CharField(max_length=500, blank=True)
    removed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["community", "created_at", "id"], name="cchat_room_idx")]
        constraints = [enum_check("status", ContentStatus, "cchat_status_valid")]


class ChatReadState(models.Model):
    """How far a person has read a community's chat (members and the community team alike)."""

    community = models.ForeignKey(Community, on_delete=models.CASCADE, related_name="+")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    last_read_at = models.DateTimeField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["community", "user"], name="chatread_one_per_user")]


class DirectThread(models.Model):
    """A private conversation between two members. The pair is stored in id order so there is exactly one thread per pair."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user_low = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    user_high = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    last_message_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-last_message_at", "-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["user_low", "user_high"], name="dmthread_one_per_pair"),
            models.CheckConstraint(condition=Q(user_low__lt=models.F("user_high")), name="dmthread_pair_in_order"),
        ]


class DirectMessage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    thread = models.ForeignKey(DirectThread, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["thread", "created_at", "id"], name="cdm_thread_idx"), models.Index(fields=["thread", "read_at"], name="cdm_unread_idx")]


class MemberBlock(models.Model):
    """Someone a member does not want to hear from: neither can send the other a direct message while it stands."""

    blocker = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="community_blocks")
    blocked = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["blocker", "blocked"], name="memberblock_one_per_pair"),
            models.CheckConstraint(condition=~Q(blocker=models.F("blocked")), name="memberblock_not_self"),
        ]
