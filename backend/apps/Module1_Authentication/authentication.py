from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.settings import api_settings

from apps.common.choices import UserStatus
from apps.common.permissions import ONBOARDING_PATHS, is_onboarding_owner

from .models import User


class StatusAwareJWTAuthentication(JWTAuthentication):
    """Loads the user from the database on every request and rejects any account
    that is not active, so suspension takes effect before the token expires.

    One exception: the founding admin of a company waiting for approval may use the few onboarding endpoints
    (`common.permissions.ONBOARDING_PATHS`) to finish the company profile. DRF builds this class per request, so the
    path is kept on the instance."""

    def authenticate(self, request):
        self.path = request.path
        return super().authenticate(request)

    def get_user(self, validated_token):
        try:
            user_id = validated_token[api_settings.USER_ID_CLAIM]
        except KeyError:
            raise InvalidToken("Token contained no recognizable user identification.")
        try:
            user = User.objects.select_related("company_membership__company").get(
                **{api_settings.USER_ID_FIELD: user_id}
            )
        except (User.DoesNotExist, DjangoValidationError, ValueError):
            raise AuthenticationFailed("User not found.", code="user_not_found")
        if user.status != UserStatus.ACTIVE:
            if getattr(self, "path", None) in ONBOARDING_PATHS and is_onboarding_owner(user):
                return user
            raise AuthenticationFailed("Account is not active.", code="account_inactive")
        return user
