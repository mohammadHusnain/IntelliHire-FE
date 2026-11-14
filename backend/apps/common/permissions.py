from django.core.exceptions import ObjectDoesNotExist
from rest_framework.permissions import BasePermission

from .choices import CompanyStatus, MemberRole, UserRole, UserStatus

DENIED_MESSAGE = "Unauthorized access."

# The founding admin of a company that is waiting for approval (or was rejected) may sign in to finish the company
# profile, and nothing else: the authentication class lets such a user through only on ONBOARDING_PATHS.
ONBOARDING_USER_STATUSES = (UserStatus.PENDING_APPROVAL, UserStatus.REJECTED)
ONBOARDING_COMPANY_STATUSES = (CompanyStatus.PENDING, CompanyStatus.REJECTED)
ONBOARDING_PATHS = frozenset({"/api/auth/me/", "/api/auth/logout/", "/api/auth/password/change/", "/api/company/profile/"})


def get_membership(user):
    try:
        return user.company_membership
    except ObjectDoesNotExist:
        return None


def is_onboarding_owner(user):
    """A verified founding admin whose company is pending or rejected: may sign in, limited to ONBOARDING_PATHS."""
    if not (user and user.is_authenticated and user.role == UserRole.COMPANY_ADMIN):
        return False
    if user.status not in ONBOARDING_USER_STATUSES or not user.email_verified:
        return False
    membership = get_membership(user)
    return bool(
        membership and membership.is_active and membership.role == MemberRole.ADMIN
        and membership.company.status in ONBOARDING_COMPANY_STATUSES
    )  # fmt: skip


class _RolePermission(BasePermission):
    message = DENIED_MESSAGE


class IsCandidate(_RolePermission):
    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.role == UserRole.CANDIDATE)


class IsPlatformAdmin(_RolePermission):
    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.role == UserRole.PLATFORM_ADMIN)


class IsCompanyUser(_RolePermission):
    """Company admin or HR with an active membership in an approved company."""

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.role in (UserRole.COMPANY_ADMIN, UserRole.HR)):
            return False
        membership = get_membership(user)
        return bool(membership and membership.is_active and membership.company.status == CompanyStatus.APPROVED)


def CompanyRole(*roles):
    """Permission class for company users whose member role is one of `roles`."""
    allowed = frozenset(roles)

    class _CompanyRole(IsCompanyUser):
        def has_permission(self, request, view):
            return super().has_permission(request, view) and get_membership(request.user).role in allowed

    _CompanyRole.__name__ = "CompanyRole_" + "_".join(sorted(allowed))
    return _CompanyRole


class IsCompanyAdmin(IsCompanyUser):
    def has_permission(self, request, view):
        return super().has_permission(request, view) and get_membership(request.user).role == MemberRole.ADMIN


class IsCompanyUserOrOnboarding(IsCompanyUser):
    """A company user, or the founding admin of a company still waiting for approval (the company profile only)."""

    def has_permission(self, request, view):
        return super().has_permission(request, view) or is_onboarding_owner(request.user)


class IsCompanyAdminOrOnboarding(IsCompanyAdmin):
    def has_permission(self, request, view):
        return super().has_permission(request, view) or is_onboarding_owner(request.user)
