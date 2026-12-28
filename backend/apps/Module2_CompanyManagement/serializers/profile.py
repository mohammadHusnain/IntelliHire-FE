from rest_framework import serializers

from apps.common.validators import validate_hex_color, validate_phone, validate_profile_image

from ..models import Company, CompanySize
from ..services.profile import profile_completion

NAME_TAKEN = "A company with this name is already registered."


class BrandColorField(serializers.CharField):
    """#RRGGBB in capitals, or blank for the IntelliHire colours."""

    def __init__(self, **kwargs):
        super().__init__(required=False, allow_blank=True, max_length=7, validators=[validate_hex_color], **kwargs)

    def to_internal_value(self, data):
        return super().to_internal_value(data).upper()


class CompanyProfileSerializer(serializers.ModelSerializer):
    logo = serializers.ImageField(required=False, allow_null=True, validators=[validate_profile_image])
    primary_color = BrandColorField()
    secondary_color = BrandColorField()
    contact_phone = serializers.CharField(max_length=20, validators=[validate_phone])
    description = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    company_size = serializers.ChoiceField(choices=CompanySize.choices, required=False, allow_blank=True)
    profile_completion = serializers.SerializerMethodField()

    class Meta:
        model = Company
        fields = [
            "id",
            "name",
            "slug",
            "industry",
            "official_email",
            "contact_phone",
            "website",
            "description",
            "headquarters",
            "logo",
            "primary_color",
            "secondary_color",
            "company_size",
            "status",
            "rejection_reason",
            "profile_completion",
            "created_at",
        ]
        read_only_fields = ["id", "slug", "official_email", "status", "rejection_reason", "created_at"]

    def get_profile_completion(self, company) -> int:
        return profile_completion(company)

    def validate_name(self, value):
        value = value.strip()
        if Company.objects.filter(name__iexact=value).exclude(pk=self.instance.pk).exists():
            raise serializers.ValidationError(NAME_TAKEN)
        return value
