"""The plans as Stripe knows them: one product and one monthly price per paid plan, and the billing portal settings.

Nothing has to be set up by hand in the Stripe dashboard: the first checkout makes the price (found again by its lookup
key, so it is never made twice) and the first portal visit makes a portal configuration that lists the paid plans, so
an administrator can switch between them, cancel, renew, change the card and see invoices.
"""
import hashlib

from django.conf import settings
from django.core.cache import cache

from ..models import FREE, Plan

PORTAL_CACHE_KEY = "payments:portal-configuration"


def lookup_key(plan):
    """Changes when the price changes, so a new price is made instead of reusing the old amount."""
    return f"intellihire_{plan.code}_{plan.price_cents}{plan.currency}_month"


def _id(value):
    return value.get("id") if isinstance(value, dict) else value


def ensure_price(plan, api):
    """The Stripe price id of a paid plan, made (with its product) the first time it is needed."""
    if plan.stripe_price_id:
        return plan.stripe_price_id
    key = lookup_key(plan)
    price = api.find_price(key)
    if price is None:
        product = plan.stripe_product_id or api.create_product(
            name=f"Intelli-Hire {plan.name}", plan_code=plan.code, idempotency_key=f"intellihire-product-{plan.code}-{plan.price_cents}{plan.currency}"
        )["id"]  # fmt: skip
        price = api.create_price(product=product, unit_amount=plan.price_cents, currency=plan.currency, lookup_key=key, plan_code=plan.code)
    plan.stripe_price_id, plan.stripe_product_id = price["id"], _id(price.get("product")) or plan.stripe_product_id
    Plan.objects.filter(pk=plan.pk).update(stripe_price_id=plan.stripe_price_id, stripe_product_id=plan.stripe_product_id)
    return plan.stripe_price_id


def plan_for_price(price, metadata=None):
    """The plan a Stripe price (an id or a price object) stands for, or None."""
    price_id = _id(price)
    found = Plan.objects.filter(stripe_price_id=price_id).first() if price_id else None
    if found is None and isinstance(price, dict):
        code = (price.get("metadata") or {}).get("plan")
        found = Plan.objects.filter(code=code).exclude(code=FREE).first() if code else None
        if found is None and _id(price.get("product")):
            found = Plan.objects.filter(stripe_product_id=_id(price.get("product"))).first()
    if found is None and metadata and metadata.get("plan"):
        found = Plan.objects.filter(code=metadata["plan"]).exclude(code=FREE).first()
    return found


def ensure_portal_configuration(api):
    """The id of a billing portal configuration that offers the current paid plans."""
    products = []
    for plan in Plan.objects.filter(is_active=True).exclude(code=FREE).order_by("sort_order", "price_cents"):
        price = ensure_price(plan, api)
        products.append({"product": plan.stripe_product_id, "prices": [price]})
    fingerprint = hashlib.sha256(repr(products).encode()).hexdigest()[:16]
    key = f"{PORTAL_CACHE_KEY}:{fingerprint}"
    cached = cache.get(key)
    if cached:
        return cached
    found = next((c["id"] for c in api.list_portal_configurations() if (c.get("metadata") or {}).get("intellihire") == fingerprint), None)
    if found is None:
        features = {
            "invoice_history": {"enabled": True},
            "payment_method_update": {"enabled": True},
            "subscription_cancel": {"enabled": True, "mode": "at_period_end"},
        }
        if products:
            features["subscription_update"] = {
                "enabled": True, "default_allowed_updates": ["price"], "proration_behavior": "create_prorations", "products": products,
            }  # fmt: skip
        found = api.create_portal_configuration({
            "business_profile": {"headline": "Intelli-Hire: your company's plan and invoices"},
            "default_return_url": f"{settings.FRONTEND_URL}/company/billing",
            "features": features,
            "metadata": {"intellihire": fingerprint},
        })["id"]  # fmt: skip
    cache.set(key, found, settings.STRIPE_PORTAL_CACHE_SECONDS)
    return found
