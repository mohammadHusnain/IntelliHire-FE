"""Company billing endpoints (JWT; plans and usage for every company user, buying and history for company admins) and the
Stripe webhook (no login: it is authenticated by its signature)."""
import logging

from django.conf import settings
from django.core.exceptions import RequestDataTooBig
from django.db.models import Q
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status as http
from rest_framework.generics import GenericAPIView, ListAPIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.common.choices import MemberRole
from apps.common.pagination import StandardPagination
from apps.common.permissions import IsCompanyAdmin, IsCompanyUser, get_membership
from apps.Module5_Foundation.serializers import ErrorSerializer

from . import stripe_api
from .models import Payment, Plan
from .serializers import BillingOverviewSerializer, CheckoutSerializer, PaymentSerializer, RedirectSerializer, WebhookResultSerializer
from .services import checkout, plans, webhooks

logger = logging.getLogger(__name__)

NOT_SET_UP = OpenApiResponse(ErrorSerializer, description="Stripe is not set up on the server (code `payments_not_configured`).")
STRIPE_DOWN = OpenApiResponse(ErrorSerializer, description="Stripe refused the request or could not be reached (code `stripe_error`).")


class _BillingView(GenericAPIView):
    filter_backends = []
    pagination_class = None
    queryset = Payment.objects.none()

    def company(self, request):
        return get_membership(request.user).company


class BillingOverviewView(_BillingView):
    permission_classes = [IsCompanyUser]
    serializer_class = BillingOverviewSerializer

    @extend_schema(
        summary="Plans, the plan in force and the current usage (FR-100)",
        description="Every company user may look; `can_manage` is true for company admins, who alone may buy or change the plan.",
        responses={200: BillingOverviewSerializer},
    )
    def get(self, request):
        company = self.company(request)
        subscription, plan, usage = plans.usage(company)
        problem = stripe_api.config_problem()
        options = Plan.objects.filter(Q(is_active=True) | Q(pk=subscription.plan_id)).order_by("sort_order", "price_cents")
        data = {
            "payments_ready": not problem,
            "payments_message": stripe_api.PROBLEM_MESSAGES.get(problem, ""),
            "can_manage": get_membership(request.user).role == MemberRole.ADMIN,
            "plan": plan,
            "subscription": {
                "plan": subscription.plan.code,
                "status": subscription.status,
                "status_label": subscription.get_status_display(),
                "is_paid": bool(subscription.stripe_subscription_id),
                "has_billing_account": bool(subscription.stripe_customer_id),
                "current_period_end": subscription.current_period_end,
                "cancel_at_period_end": subscription.cancel_at_period_end,
            },
            "usage": usage,
            "plans": list(options),
        }
        return Response(BillingOverviewSerializer(data, context={"current_plan": plan.code}).data)


class CheckoutView(_BillingView):
    permission_classes = [IsCompanyAdmin]
    serializer_class = CheckoutSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "billing"

    @extend_schema(
        summary="Start paying for a plan: a Stripe Checkout page (FR-101)",
        description="Returns the Stripe page to send the browser to. The plan becomes active only when Stripe's signed webhook confirms the payment.",
        request=CheckoutSerializer,
        responses={
            200: RedirectSerializer,
            400: OpenApiResponse(description="Not a paid plan that can be bought."),
            409: OpenApiResponse(ErrorSerializer, description="The company already pays for a plan: change it in the billing portal (code `already_subscribed`)."),
            502: STRIPE_DOWN,
            503: NOT_SET_UP,
        },
    )
    def post(self, request):
        body = CheckoutSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        return Response(checkout.start_checkout(company=self.company(request), plan_code=body.validated_data["plan"]))


class PortalView(_BillingView):
    permission_classes = [IsCompanyAdmin]
    serializer_class = RedirectSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "billing"

    @extend_schema(
        summary="Open the Stripe billing portal: change, renew or cancel the plan (FR-103)",
        request=None,
        responses={
            200: RedirectSerializer,
            409: OpenApiResponse(ErrorSerializer, description="The company never paid for a plan, so it has no billing account (code `no_billing_account`)."),
            502: STRIPE_DOWN,
            503: NOT_SET_UP,
        },
    )
    def post(self, request):
        return Response(checkout.open_portal(company=self.company(request)))


class PaymentListView(ListAPIView):
    """The company's payments, newest first (FR-105). Company admins only."""

    permission_classes = [IsCompanyAdmin]
    serializer_class = PaymentSerializer
    pagination_class = StandardPagination
    filter_backends = []

    def get_queryset(self):
        return Payment.objects.filter(company=get_membership(self.request.user).company).select_related("plan").order_by("-created_at")

    @extend_schema(summary="Payment history with status and invoice reference (FR-105)")
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)


def _error(message, code, status):
    return Response({"detail": message, "code": code}, status=status)


class StripeWebhookView(APIView):
    """Stripe calls this for every event. It is public: the Stripe-Signature header over the raw body is what proves the caller."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = []

    @extend_schema(
        summary="Stripe webhook (FR-102)",
        description=(
            "Verifies the `Stripe-Signature` header, records the event id so a repeat is processed once, and updates the "
            f"subscription and payment records. Events used: {', '.join(webhooks.EVENT_TYPES)}. Others are acknowledged and ignored."
        ),
        auth=[],
        request={"application/json": OpenApiTypes.OBJECT},
        responses={
            200: WebhookResultSerializer,
            400: OpenApiResponse(ErrorSerializer, description="Bad or missing signature (`invalid_signature`), or not a Stripe event (`invalid_event`)."),
            503: OpenApiResponse(ErrorSerializer, description="Not set up, or Stripe could not be reached while processing: Stripe will retry."),
        },
    )
    def post(self, request):
        if not settings.STRIPE_WEBHOOK_SECRET:
            return _error(stripe_api.PROBLEM_MESSAGES["missing_webhook_secret"], "payments_not_configured", http.HTTP_503_SERVICE_UNAVAILABLE)
        try:
            payload = request.body
        except RequestDataTooBig:
            return _error("The request is too large.", "too_large", http.HTTP_413_REQUEST_ENTITY_TOO_LARGE)
        try:
            outcome = webhooks.receive(payload, request.headers.get("Stripe-Signature", ""))
        except stripe_api.SignatureError as exc:
            logger.warning("Refused a Stripe webhook: %s", exc)
            return _error("The Stripe signature is missing or wrong.", "invalid_signature", http.HTTP_400_BAD_REQUEST)
        except webhooks.BadEvent as exc:
            return _error(str(exc), "invalid_event", http.HTTP_400_BAD_REQUEST)
        except stripe_api.StripeError:
            return _error("Stripe could not be reached while processing the event. It will be retried.", "stripe_error", http.HTTP_503_SERVICE_UNAVAILABLE)
        return Response({"received": True, "outcome": outcome})
