"""Starting a subscription (Stripe Checkout, FR-101) and managing it (the Stripe billing portal, FR-103).

Both only send the browser to a page Stripe hosts: the card is typed there, never here. Coming back from Checkout
changes nothing by itself: the plan is activated by the signed webhook (see webhooks.py), so a closed tab or a forged
"success" link cannot grant a plan.
"""
from django.conf import settings
from django.db import transaction
from rest_framework import serializers

from apps.common.errors import ApiError

from .. import stripe_api
from ..models import Plan
from . import catalog, plans


def require_payments():
    problem = stripe_api.config_problem()
    if problem:
        raise ApiError(stripe_api.PROBLEM_MESSAGES[problem], "payments_not_configured", 503)


def _stripe(call, what):
    try:
        return call()
    except stripe_api.StripeError as exc:
        raise ApiError(f"{what} {exc.message}", "stripe_error", 502) from exc


def _billing_url(query):
    return f"{settings.FRONTEND_URL}/company/billing?{query}"


def _ensure_not_subscribed(subscription):
    if subscription.stripe_subscription_id:
        raise ApiError(f"The company already has the {subscription.plan.name} plan. Change or cancel it in the billing portal.", "already_subscribed", 409)


def _close_other_ways_to_pay(api, customer):
    """At most one payable page per company, so a second tab cannot start a second subscription.

    Subscriptions are read before and after: a payment made just now may not have reached us by webhook yet, and one can
    complete while the open pages are being expired.
    """

    def ensure_none_paid():
        if any(s.get("status") not in ("incomplete", "incomplete_expired", "canceled") for s in api.list_subscriptions(customer)):
            raise ApiError("A payment for this company has already been made and is being confirmed. Refresh this page in a moment.", "already_subscribed", 409)

    ensure_none_paid()
    open_sessions = api.list_open_checkout_sessions(customer)
    for session in open_sessions:
        api.expire_checkout_session(session["id"])
    if open_sessions:
        ensure_none_paid()


def start_checkout(*, company, plan_code):
    """A Stripe Checkout session for `plan_code` -> {"url", "session_id"}. The browser is sent to `url`."""
    require_payments()
    plan = Plan.objects.filter(code=plan_code, is_active=True).first()
    if plan is None:
        raise serializers.ValidationError({"plan": ["Choose one of the available plans."]})
    if plan.is_free:
        raise serializers.ValidationError({"plan": ["The Free plan needs no payment. To go back to it, cancel the paid plan in the billing portal."]})
    api = stripe_api.client()
    with transaction.atomic():
        subscription = plans.subscription_for(company, lock=True)
        _ensure_not_subscribed(subscription)
        if not subscription.stripe_customer_id:
            customer = _stripe(
                lambda: api.create_customer(name=company.name, email=company.official_email, company_id=str(company.pk)),
                "The payment page could not be opened:",
            )  # fmt: skip
            subscription.stripe_customer_id = customer["id"]
            subscription.save(update_fields=["stripe_customer_id", "updated_at"])
    price = _stripe(lambda: catalog.ensure_price(plan, api), "The payment page could not be opened:")
    reference = {"company_id": str(company.pk), "plan": plan.code}
    with transaction.atomic():  # the row lock makes two clicks at the same moment take turns
        subscription = plans.subscription_for(company, lock=True)
        _ensure_not_subscribed(subscription)
        _stripe(lambda: _close_other_ways_to_pay(api, subscription.stripe_customer_id), "The payment page could not be opened:")
        session = _stripe(
            lambda: api.create_checkout_session({
                "mode": "subscription",
                "customer": subscription.stripe_customer_id,
                "client_reference_id": str(company.pk),
                "line_items": [{"price": price, "quantity": 1}],
                "success_url": _billing_url("checkout=success&session_id={CHECKOUT_SESSION_ID}"),
                "cancel_url": _billing_url("checkout=cancelled"),
                "metadata": reference,
                "subscription_data": {"metadata": reference},
            }),
            "The payment page could not be opened:",
        )  # fmt: skip
    return {"url": session["url"], "session_id": session["id"]}


def open_portal(*, company):
    """A Stripe billing portal session -> {"url"}: change plan, cancel or renew, change the card, see the invoices."""
    require_payments()
    subscription = plans.subscription_for(company)
    if not subscription.stripe_customer_id:
        raise ApiError("There is no billing account yet. Choose a paid plan first.", "no_billing_account", 409)
    api = stripe_api.client()
    configuration = _stripe(lambda: catalog.ensure_portal_configuration(api), "The billing portal could not be opened:")
    session = _stripe(
        lambda: api.create_portal_session(
            {"customer": subscription.stripe_customer_id, "return_url": _billing_url("portal=returned"), "configuration": configuration}
        ),
        "The billing portal could not be opened:",
    )  # fmt: skip
    return {"url": session["url"]}
