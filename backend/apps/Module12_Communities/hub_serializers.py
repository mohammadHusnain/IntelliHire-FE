"""Request bodies of the community hub. Responses are plain objects built in `services/shape.py`."""
from django.conf import settings
from django.core.validators import URLValidator
from rest_framework import serializers

from apps.common.validators import validate_profile_image
from apps.Module3_JobPosting.models import JobPosting, JobStatus

from .models import PostKind, ReactionKind
from .services import limits

LINK_VALIDATOR = URLValidator(schemes=["http", "https"])


class MentionsField(serializers.ListField):
    child = serializers.UUIDField()

    def __init__(self, **kwargs):
        kwargs.setdefault("required", False)
        kwargs.setdefault("max_length", settings.COMMUNITY_MAX_MENTIONS)
        super().__init__(**kwargs)


class PostCreateSerializer(serializers.Serializer):
    """A post. A member chooses text, question, resource or image; the community team can also post job, internship, event and announcement."""

    kind = serializers.ChoiceField(choices=PostKind.choices)
    title = serializers.CharField(max_length=limits.TITLE_CHARS, required=False, allow_blank=True, default="")
    body = serializers.CharField(max_length=limits.POST_CHARS, required=False, allow_blank=True, default="")
    link_url = serializers.URLField(max_length=limits.LINK_CHARS, required=False, allow_blank=True, default="", validators=[LINK_VALIDATOR], help_text="A resource: the link being shared (http or https).")
    image = serializers.ImageField(required=False, validators=[validate_profile_image], help_text="An image post: JPG or PNG up to 2 MB. Send the request as multipart/form-data.")
    mentions = MentionsField(help_text="Ids of people in this community that the text mentions.")
    job = serializers.PrimaryKeyRelatedField(queryset=JobPosting.objects.all(), required=False, allow_null=True, help_text="Team only: a published job of the company.")
    apply_url = serializers.URLField(max_length=limits.LINK_CHARS, required=False, allow_blank=True, default="", help_text="Team only.")
    closes_at = serializers.DateTimeField(required=False, allow_null=True, help_text="Team only.")
    notify_members = serializers.BooleanField(required=False, default=False, help_text="Team only, official posts: tell every member in-app (and by email if they opted in).")

    def validate_job(self, job):
        community = self.context["community"]
        if job is not None and (job.company_id != community.company_id or job.status == JobStatus.DRAFT):
            raise serializers.ValidationError("Choose a published job of your company.")
        return job

    def validate_title(self, value):
        return value.strip()


class PostEditSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=limits.TITLE_CHARS, required=False, allow_blank=True)
    body = serializers.CharField(max_length=limits.POST_CHARS, required=False, allow_blank=True)
    link_url = serializers.URLField(max_length=limits.LINK_CHARS, required=False, allow_blank=True, validators=[LINK_VALIDATOR])
    mentions = MentionsField()


class CommentSerializer(serializers.Serializer):
    body = serializers.CharField(max_length=limits.COMMENT_CHARS, trim_whitespace=True)
    parent_id = serializers.UUIDField(required=False, allow_null=True, help_text="The comment being replied to (a reply to a reply stays in the same thread).")
    mentions = MentionsField()


class CommentEditSerializer(serializers.Serializer):
    body = serializers.CharField(max_length=limits.COMMENT_CHARS, trim_whitespace=True)
    mentions = MentionsField()


class HubReasonSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=limits.REASON_CHARS, trim_whitespace=True)


class PinSerializer(serializers.Serializer):
    pinned = serializers.BooleanField()


class LockSerializer(serializers.Serializer):
    locked = serializers.BooleanField()


class ReactionSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=ReactionKind.choices)


class ChatSendSerializer(serializers.Serializer):
    body = serializers.CharField(max_length=limits.CHAT_CHARS, trim_whitespace=True)
    reply_to = serializers.UUIDField(required=False, allow_null=True)
    mentions = MentionsField()


class RestrictSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=limits.REASON_CHARS, trim_whitespace=True)
    days = serializers.IntegerField(required=False, allow_null=True, min_value=1, help_text="How long; leave empty to restrict until you lift it.")


class ReportSerializer(serializers.Serializer):
    target_type = serializers.ChoiceField(choices=[("post", "post"), ("comment", "comment"), ("message", "message")])
    target_id = serializers.UUIDField()
    reason = serializers.CharField(max_length=limits.REPORT_CHARS, trim_whitespace=True)


class HubMeUpdateSerializer(serializers.Serializer):
    show_in_directory = serializers.BooleanField()


class DirectStartSerializer(serializers.Serializer):
    user_id = serializers.UUIDField()
    body = serializers.CharField(max_length=limits.DM_CHARS, trim_whitespace=True)


class DirectSendSerializer(serializers.Serializer):
    body = serializers.CharField(max_length=limits.DM_CHARS, trim_whitespace=True)


class BlockSerializer(serializers.Serializer):
    user_id = serializers.UUIDField()
