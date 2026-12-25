"""The little of Stripe this module needs, over its REST API (no SDK): a few calls and the webhook signature check.

Every call goes through `StripeClient.request`, which the tests replace, so no test ever reaches Stripe.
Stripe takes form-encoded parameters with nested names (`line_items[0][price]=...`) and answers in JSON;
an error answer is {"error": {"type", "code", "message"}}.
"""
import hashlib
import hmac
import logging
import time

import requests
from django.conf import settings

logger = logging.getLogger(__name__)

TEST_KEY_PREFIXES = ("sk_test_", "rk_test_")


class StripeError(Exception):
    """Stripe refused the request (`status` is Stripe's HTTP status) or could not be reached (`status` 0)."""

    def __init__(self, message, code="stripe_error", status=0):
        super().__init__(message)
        self.message, self.code, self.status = message, code, status


class SignatureError(Exception):
    """The webhook request is not a genuine, recent Stripe event."""


# --- Configuration ----------------------------------------------------------------------------------------------
def config_problem():
    """Why payments are off, as a short code, or "" when Stripe is fully set up."""
    key = settings.STRIPE_SECRET_KEY
    if not key:
        return "missing_secret_key"
    if not key.startswith(TEST_KEY_PREFIXES) and not settings.STRIPE_ALLOW_LIVE:
        return "live_key_refused"
    if not settings.STRIPE_WEBHOOK_SECRET:
        return "missing_webhook_secret"
    return ""


PROBLEM_MESSAGES = {
    "missing_secret_key": "Online payments are not set up on this server yet (STRIPE_SECRET_KEY is empty).",
    "live_key_refused": "This server only accepts Stripe test keys. Use a key that starts with sk_test_.",
    "missing_webhook_secret": "Online payments are not set up on this server yet (STRIPE_WEBHOOK_SECRET is empty).",
}


# --- Form encoding ----------------------------------------------------------------------------------------------
def encode(params, prefix=""):
    """Stripe's nested form encoding: {"a": {"b": [1]}} -> [("a[b][0]", "1")]. None values are left out."""
    pairs = []
    items = params.items() if isinstance(params, dict) else enumerate(params)
    for key, value in items:
        name = f"{prefix}[{key}]" if prefix else str(key)
        if value is None:
            continue
        if isinstance(value, (dict, list, tuple)):
            pairs.extend(encode(value, name))
        elif isinstance(value, bool):
            pairs.append((name, "true" if value else "false"))
        else:
            pairs.append((name, str(value)))
    return pairs


# --- HTTP -------------------------------------------------------------------------------------------------------
class StripeClient:
    def __init__(self, secret_key=None):
        self.secret_key = secret_key or settings.STRIPE_SECRET_KEY

    def request(self, method, path, params=None, idempotency_key=None):
        """One API call -> the decoded JSON object. Raises StripeError."""
        headers = {"Authorization": f"Bearer {self.secret_key}"}
        if idempotency_key:
            headers["Idempotency-Key"] = idempotency_key
        url = f"{settings.STRIPE_API_URL}{path}"
        data = encode(params or {})
        try:
            if method == "GET":
                response = requests.get(url, params=data, headers=headers, timeout=settings.STRIPE_TIMEOUT_SECONDS)
            else:
                response = requests.request(method, url, data=data, headers=headers, timeout=settings.STRIPE_TIMEOUT_SECONDS)
        except requests.RequestException as exc:
            logger.warning("Stripe could not be reached: %s", type(exc).__name__)
            raise StripeError("Stripe could not be reached. Please try again in a moment.", "stripe_unreachable") from exc
        try:
            body = response.json()
        except ValueError:
            body = {}
        if response.status_code >= 400:
            error = body.get("error") or {}
            logger.warning("Stripe refused %s %s: %s %s", method, path, response.status_code, error.get("code") or error.get("type"))
            raise StripeError(error.get("message") or "Stripe refused the request.", error.get("code") or error.get("type") or "stripe_error", response.status_code)
        return body

    # The calls this module makes -----------------------------------------------------------------------------
    def create_customer(self, *, name, email, company_id):
        return self.request(
            "POST", "/v1/customers", {"name": name, "email": email, "metadata": {"company_id": company_id}},
            idempotency_key=f"intellihire-customer-{company_id}",
        )  # fmt: skip

    def create_checkout_session(self, params):
        return self.request("POST", "/v1/checkout/sessions", params)

    def list_open_checkout_sessions(self, customer):
        return self.request("GET", "/v1/checkout/sessions", {"customer": customer, "status": "open", "limit": 100}).get("data") or []

    def expire_checkout_session(self, session_id):
        return self.request("POST", f"/v1/checkout/sessions/{session_id}/expire")

    def list_subscriptions(self, customer):
        """The customer's subscriptions that have not ended (Stripe leaves canceled ones out)."""
        return self.request("GET", "/v1/subscriptions", {"customer": customer, "limit": 100}).get("data") or []

    def create_portal_session(self, params):
        return self.request("POST", "/v1/billing_portal/sessions", params)

    def retrieve_subscription(self, subscription_id):
        return self.request("GET", f"/v1/subscriptions/{subscription_id}")

    def find_price(self, lookup_key):
        found = self.request("GET", "/v1/prices", {"lookup_keys": [lookup_key], "active": True, "limit": 1}).get("data") or []
        return found[0] if found else None

    def create_product(self, *, name, plan_code, idempotency_key):
        return self.request("POST", "/v1/products", {"name": name, "metadata": {"plan": plan_code}}, idempotency_key=idempotency_key)

    def create_price(self, *, product, unit_amount, currency, lookup_key, plan_code):
        return self.request(
            "POST", "/v1/prices",
            {"product": product, "unit_amount": unit_amount, "currency": currency, "recurring": {"interval": "month"},
             "lookup_key": lookup_key, "metadata": {"plan": plan_code}},
            idempotency_key=f"intellihire-{lookup_key}",
        )  # fmt: skip

    def list_portal_configurations(self):
        return self.request("GET", "/v1/billing_portal/configurations", {"active": True, "limit": 100}).get("data") or []

    def create_portal_configuration(self, params):
        return self.request("POST", "/v1/billing_portal/configurations", params)


def client():
    return StripeClient()


# --- Webhook signature ------------------------------------------------------------------------------------------
def verify_signature(payload, header, secret=None, tolerance=None, now=None):
    """Check the `Stripe-Signature` header ("t=<unix time>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">") against the raw body.

    Raises SignatureError unless one v1 signature matches and the timestamp is within the tolerance.
    """
    secret = secret if secret is not None else settings.STRIPE_WEBHOOK_SECRET
    tolerance = settings.STRIPE_WEBHOOK_TOLERANCE_SECONDS if tolerance is None else tolerance
    if not secret:
        raise SignatureError("No webhook secret is configured.")
    if not header:
        raise SignatureError("The Stripe-Signature header is missing.")
    timestamp, signatures = None, []
    for part in header.split(","):
        name, _, value = part.strip().partition("=")
        if name == "t":
            timestamp = value
        elif name == "v1":
            signatures.append(value)
    if not timestamp or not timestamp.isdigit() or not signatures:
        raise SignatureError("The Stripe-Signature header is malformed.")
    body = payload if isinstance(payload, bytes) else payload.encode("utf-8")
    expected = hmac.new(secret.encode("utf-8"), timestamp.encode("ascii") + b"." + body, hashlib.sha256).hexdigest()
    if not any(hmac.compare_digest(expected, candidate) for candidate in signatures):
        raise SignatureError("The signature does not match.")
    if abs((now if now is not None else time.time()) - int(timestamp)) > tolerance:
        raise SignatureError("The event is too old.")
    return int(timestamp)


def sign(payload, secret, timestamp=None):
    """A valid Stripe-Signature header for `payload` (used by the tests and by `manage.py stripe_check`)."""
    timestamp = int(time.time()) if timestamp is None else timestamp
    body = payload if isinstance(payload, bytes) else payload.encode("utf-8")
    digest = hmac.new(secret.encode("utf-8"), str(timestamp).encode("ascii") + b"." + body, hashlib.sha256).hexdigest()
    return f"t={timestamp},v1={digest}"
