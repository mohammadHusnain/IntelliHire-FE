"""Stripe is never called from a test: FakeStripe replaces StripeClient.request, answers the way Stripe does and records
every call. Webhook events are built here and signed with the test secret, exactly as Stripe signs them."""
import itertools
import json
import time

import pytest

from apps.common.choices import MemberRole
from apps.Module3_JobPosting.tests.conftest import job_factory  # noqa: F401

from .. import stripe_api
from ..models import Subscription, SubscriptionStatus
from ..services import plans

WEBHOOK_SECRET = "whsec_test_intellihire"
WEBHOOK = "/api/billing/webhook/"
BILLING = "/api/company/billing/"
DAY = 86400


@pytest.fixture(autouse=True)
def _plans(db):
    """The plans of migration 0002 (a transactional test elsewhere may have emptied the table)."""
    plans.ensure_default_plans()


@pytest.fixture
def stripe_keys(settings):
    settings.STRIPE_SECRET_KEY = "sk_test_intellihire"
    settings.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET
    return settings


@pytest.fixture
def limits_on(settings):
    settings.BILLING_ENFORCE_LIMITS = True


class FakeStripe:
    def __init__(self):
        self.calls = []
        self.subscriptions = {}
        self.prices = {}
        self.portal_configurations = []
        self.sessions = {}  # Checkout session id -> its object
        self.failing = {}  # path prefix -> StripeError raised for it
        self._n = itertools.count(1)

    def n(self):
        return next(self._n)

    def paths(self, method=None):
        return [path for m, path, _, _ in self.calls if method in (None, m)]

    def params(self, path):
        return [params for _, p, params, _ in self.calls if p == path]

    def request(self, method, path, params=None, idempotency_key=None):
        params = params or {}
        self.calls.append((method, path, params, idempotency_key))
        for prefix, error in self.failing.items():
            if path.startswith(prefix):
                raise error
        if (method, path) == ("POST", "/v1/customers"):
            return {"id": f"cus_{self.n()}", "object": "customer"}
        if (method, path) == ("GET", "/v1/prices"):
            found = [self.prices[key] for key in params.get("lookup_keys", []) if key in self.prices]
            return {"object": "list", "data": found}
        if (method, path) == ("POST", "/v1/products"):
            return {"id": f"prod_{self.n()}", "object": "product"}
        if (method, path) == ("POST", "/v1/prices"):
            price = {"id": f"price_{self.n()}", "object": "price", "product": params["product"], "lookup_key": params["lookup_key"], "metadata": params.get("metadata", {})}
            self.prices[params["lookup_key"]] = price
            return price
        if (method, path) == ("POST", "/v1/checkout/sessions"):
            session_id = f"cs_test_{self.n()}"
            self.sessions[session_id] = {
                "id": session_id, "object": "checkout.session", "customer": params["customer"], "status": "open", "url": f"https://checkout.stripe.com/c/pay/{session_id}",
            }  # fmt: skip
            return self.sessions[session_id]
        if (method, path) == ("GET", "/v1/checkout/sessions"):
            return {"object": "list", "data": [s for s in self.sessions.values() if s["customer"] == params["customer"] and s["status"] == params["status"]]}
        if method == "POST" and path.startswith("/v1/checkout/sessions/") and path.endswith("/expire"):
            session = self.sessions[path.split("/")[4]]
            session["status"] = "expired"
            return session
        if (method, path) == ("GET", "/v1/subscriptions"):
            return {"object": "list", "data": [s for s in self.subscriptions.values() if s["customer"] == params["customer"] and s["status"] != "canceled"]}
        if (method, path) == ("POST", "/v1/billing_portal/sessions"):
            return {"id": f"bps_{self.n()}", "object": "billing_portal.session", "url": "https://billing.stripe.com/p/session/test_1"}
        if (method, path) == ("GET", "/v1/billing_portal/configurations"):
            return {"object": "list", "data": list(self.portal_configurations)}
        if (method, path) == ("POST", "/v1/billing_portal/configurations"):
            configuration = {"id": f"bpc_{self.n()}", "object": "billing_portal.configuration", "metadata": params.get("metadata", {})}
            self.portal_configurations.append(configuration)
            return configuration
        if method == "GET" and path.startswith("/v1/subscriptions/"):
            found = self.subscriptions.get(path.rsplit("/", 1)[1])
            if found is None:
                raise stripe_api.StripeError("No such subscription", "resource_missing", 404)
            return found
        raise AssertionError(f"FakeStripe has no answer for {method} {path}")


@pytest.fixture
def fake_stripe(monkeypatch):
    fake = FakeStripe()
    monkeypatch.setattr(stripe_api.StripeClient, "request", lambda self, *args, **kwargs: fake.request(*args, **kwargs))
    return fake


@pytest.fixture
def admin(member_factory):
    return member_factory(MemberRole.ADMIN)


@pytest.fixture
def company(admin):
    return admin.company_membership.company


@pytest.fixture
def admin_client(admin, auth_client):
    return auth_client(admin)


# --- Stripe objects as Stripe sends them ---------------------------------------------------------------------------
_ids = itertools.count(1)


def stripe_subscription(sub_id, *, customer, plan="pro", status="active", company=None, price=None, old_shape=False, cancel_at_period_end=False):
    """A subscription in the current API shape (period on the item), or in the shape before 2025-03-31 (`old_shape`)."""
    now = int(time.time())
    item = {"id": f"si_{next(_ids)}", "object": "subscription_item", "price": {"id": price or f"price_{plan}", "object": "price", "product": f"prod_{plan}", "metadata": {"plan": plan}}}
    body = {
        "id": sub_id, "object": "subscription", "customer": customer, "status": status, "cancel_at_period_end": cancel_at_period_end,
        "metadata": {"company_id": str(company.pk), "plan": plan} if company else {}, "items": {"object": "list", "data": [item]},
    }  # fmt: skip
    period = {"current_period_start": now - DAY, "current_period_end": now + 29 * DAY}
    (body if old_shape else item).update(period)
    return body


def stripe_invoice(invoice_id, *, customer, subscription, paid=True, amount=2900, reason="subscription_cycle", number="ABCD1234-0001", plan="pro", old_shape=False, **extra):
    now = int(time.time())
    line = {"id": f"il_{next(_ids)}", "object": "line_item", "period": {"start": now, "end": now + 30 * DAY}}
    body = {
        "id": invoice_id, "object": "invoice", "customer": customer, "number": number, "currency": "usd",
        "amount_due": amount, "amount_paid": amount if paid else 0, "billing_reason": reason,
        "status": "paid" if paid else "open", "status_transitions": {"paid_at": now if paid else None},
        "hosted_invoice_url": f"https://invoice.stripe.com/i/acct_test/{invoice_id}", "lines": {"object": "list", "data": [line]},
    }  # fmt: skip
    if old_shape:
        body["subscription"] = subscription
        line["price"] = {"id": f"price_{plan}", "object": "price", "metadata": {"plan": plan}}
    else:
        body["parent"] = {"type": "subscription_details", "subscription_details": {"subscription": subscription, "metadata": {"plan": plan}}}
        line["pricing"] = {"type": "price_details", "price_details": {"price": f"price_{plan}", "product": f"prod_{plan}"}}
    body.update(extra)
    return body


def checkout_session(*, company, customer, subscription, plan="pro"):
    return {
        "id": f"cs_test_{next(_ids)}", "object": "checkout.session", "mode": "subscription", "payment_status": "paid", "status": "complete",
        "client_reference_id": str(company.pk), "customer": customer, "subscription": subscription,
        "metadata": {"company_id": str(company.pk), "plan": plan},
    }  # fmt: skip


def event(event_type, obj, *, event_id=None, livemode=False):
    return {
        "id": event_id or f"evt_{next(_ids)}", "object": "event", "api_version": "2025-03-31.basil", "type": event_type,
        "livemode": livemode, "created": int(time.time()), "data": {"object": obj},
    }  # fmt: skip


def deliver(client, body, *, secret=WEBHOOK_SECRET, signature=None):
    """POST an event the way Stripe does: the raw JSON body and its Stripe-Signature header."""
    raw = body if isinstance(body, (str, bytes)) else json.dumps(body)
    header = signature if signature is not None else stripe_api.sign(raw, secret)
    return client.post(WEBHOOK, data=raw, content_type="application/json", HTTP_STRIPE_SIGNATURE=header)


def subscribe(company, plan="pro", status=SubscriptionStatus.ACTIVE, customer="cus_paid", subscription="sub_paid"):
    """Put the company on a paid plan directly (as the webhook would have)."""
    row = plans.subscription_for(company)
    row.plan = plans.Plan.objects.get(code=plan)
    row.status, row.stripe_customer_id, row.stripe_subscription_id = status, customer, subscription
    row.save()
    return Subscription.objects.get(pk=row.pk)
