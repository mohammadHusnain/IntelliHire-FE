"""Stripe events (FR-102): verified, recorded once, and turned into the company's subscription and payment records.

The order of events is not guaranteed and an event can arrive twice. So:
  * every event id is written to WebhookEvent in the same transaction as its effects: a repeat finds the id and does
    nothing, and a failure rolls both back so Stripe's retry processes it again;
  * a subscription event is not trusted for the state: the subscription is read again from Stripe, so an old event
    arriving late cannot undo a newer change;
  * a paid invoice is never turned back into a failed one by a late failure event.
The payload is never stored (it can hold a customer's name and email), and it never holds card data.
"""
import datetime
import json
import logging
import uuid

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from .. import stripe_api
from ..models import EventOutcome, Payment, PaymentStatus, Subscription, SubscriptionStatus, WebhookEvent
from . import catalog, limits, notices, plans

logger = logging.getLogger(__name__)

STATUS_MAP = {
    "active": SubscriptionStatus.ACTIVE,
    "trialing": SubscriptionStatus.TRIALING,
    "past_due": SubscriptionStatus.PAST_DUE,
    "unpaid": SubscriptionStatus.UNPAID,
    "incomplete": SubscriptionStatus.INCOMPLETE,
    "paused": SubscriptionStatus.PAUSED,
}
ENDED = ("canceled", "incomplete_expired")


class BadEvent(Exception):
    """The request was signed but is not a Stripe event this endpoint can read."""


# --- Small readers (Stripe's shapes differ between API versions) -----------------------------------------------
def _ts(value):
    return datetime.datetime.fromtimestamp(int(value), tz=datetime.timezone.utc) if value else None


def _id(value):
    return value.get("id") if isinstance(value, dict) else (value or "")


def _subscription_period(subscription):
    """`current_period_*` sat on the subscription until the 2025-03-31 API version and on its items since."""
    start, end = subscription.get("current_period_start"), subscription.get("current_period_end")
    items = (subscription.get("items") or {}).get("data") or []
    if (start is None or end is None) and items:
        start, end = items[0].get("current_period_start"), items[0].get("current_period_end")
    return _ts(start), _ts(end)


def _subscription_price(subscription):
    items = (subscription.get("items") or {}).get("data") or []
    return items[0].get("price") if items else None


def _invoice_subscription(invoice):
    """The subscription an invoice bills: `invoice.subscription` before the 2025-03-31 API version, `parent.subscription_details` since."""
    parent = (invoice.get("parent") or {}).get("subscription_details") or {}
    return _id(invoice.get("subscription")) or _id(parent.get("subscription"))


def _invoice_metadata(invoice):
    parent = (invoice.get("parent") or {}).get("subscription_details") or {}
    return parent.get("metadata") or (invoice.get("subscription_details") or {}).get("metadata") or {}


def _invoice_line(invoice):
    lines = (invoice.get("lines") or {}).get("data") or []
    return lines[0] if lines else {}


def _invoice_price(line):
    pricing = (line.get("pricing") or {}).get("price_details") or {}
    return line.get("price") or pricing.get("price")


# --- Finding the company ----------------------------------------------------------------------------------------
def _as_uuid(value):
    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError, AttributeError):
        return None


def _locate(*, company_id=None, customer=None, subscription=None):
    """The company's subscription row (locked) by our company id, the Stripe subscription or the Stripe customer."""
    from apps.Module2_CompanyManagement.models import Company

    rows = Subscription.objects.select_for_update(of=("self",)).select_related("plan")
    found = None
    if subscription:
        found = rows.filter(stripe_subscription_id=subscription).first()
    if found is None and customer:
        found = rows.filter(stripe_customer_id=customer).first()
    if found is None and _as_uuid(company_id) and Company.objects.filter(pk=_as_uuid(company_id)).exists():
        plans.subscription_for(_as_uuid(company_id))
        found = rows.filter(company_id=_as_uuid(company_id)).first()
    return found


# --- Applying a subscription ------------------------------------------------------------------------------------
def _apply(row, stripe_subscription):
    """Copy a (freshly read) Stripe subscription onto the company's row; tell the admins when the plan in force changed."""
    if stripe_subscription.get("status") in ENDED:
        return _end(row)
    old_plan = plans.effective_plan(row)
    plan = catalog.plan_for_price(_subscription_price(stripe_subscription), stripe_subscription.get("metadata"))
    if plan is None:
        logger.warning("A Stripe subscription has a price that matches no plan; the company keeps its plan")
        return EventOutcome.IGNORED, "price matches no plan"
    status = STATUS_MAP.get(stripe_subscription.get("status"))
    if status is None:
        logger.warning("Unknown Stripe subscription status %r: treated as unpaid", stripe_subscription.get("status"))
        status = SubscriptionStatus.UNPAID
    row.plan, row.status = plan, status
    row.stripe_subscription_id = stripe_subscription["id"]
    row.stripe_customer_id = row.stripe_customer_id or _id(stripe_subscription.get("customer"))
    row.current_period_start, row.current_period_end = _subscription_period(stripe_subscription)
    row.cancel_at_period_end = bool(stripe_subscription.get("cancel_at_period_end") or stripe_subscription.get("cancel_at"))
    row.ended_at = None
    row.save()
    new_plan = plans.effective_plan(row)
    if new_plan.pk != old_plan.pk:
        if not new_plan.is_free:
            notices.plan_changed(row, old_plan)
        if new_plan.max_cv_analyses_per_month > old_plan.max_cv_analyses_per_month:
            limits.release_waiting_analyses(row.company_id)
    return EventOutcome.PROCESSED, f"{plan.code} {status}"


def _end(row):
    """The paid subscription is over: back to Free. Open jobs stay open; new ones count against Free."""
    was_paid = bool(row.stripe_subscription_id) or not row.plan.is_free
    old_plan = row.plan
    row.plan, row.status = plans.free_plan(), SubscriptionStatus.ACTIVE
    row.stripe_subscription_id = ""
    row.current_period_start = row.current_period_end = None
    row.cancel_at_period_end = False
    row.ended_at = timezone.now()
    row.save()
    if was_paid and not old_plan.is_free:
        notices.subscription_ended(row, old_plan)
    return EventOutcome.PROCESSED, "ended"


def _fresh_subscription(subscription_id):
    """The subscription as Stripe has it now; {"status": "canceled"} when Stripe no longer knows it."""
    try:
        return stripe_api.client().retrieve_subscription(subscription_id)
    except stripe_api.StripeError as exc:
        if exc.status == 404:
            return {"id": subscription_id, "status": "canceled"}
        raise


# --- The handlers -----------------------------------------------------------------------------------------------
def _checkout_completed(session):
    if session.get("mode") != "subscription":
        return EventOutcome.IGNORED, "not a subscription checkout", None
    metadata = session.get("metadata") or {}
    stripe_subscription = _id(session.get("subscription"))
    row = _locate(company_id=session.get("client_reference_id") or metadata.get("company_id"), customer=_id(session.get("customer")))
    if row is None or not stripe_subscription:
        return EventOutcome.IGNORED, "no company or subscription", None
    if row.stripe_subscription_id and row.stripe_subscription_id != stripe_subscription and row.in_good_standing:
        logger.warning("A company completed a second checkout while subscribed; the newer subscription is used")
    outcome, note = _apply(row, _fresh_subscription(stripe_subscription))
    return outcome, note, row.company_id


def _subscription_changed(subscription):
    row = _locate(company_id=(subscription.get("metadata") or {}).get("company_id"), customer=_id(subscription.get("customer")), subscription=subscription["id"])
    if row is None:
        return EventOutcome.IGNORED, "no company", None
    if row.stripe_subscription_id and row.stripe_subscription_id != subscription["id"]:
        return EventOutcome.IGNORED, "not the company's current subscription", row.company_id
    outcome, note = _apply(row, _fresh_subscription(subscription["id"]))
    return outcome, note, row.company_id


def _subscription_deleted(subscription):
    row = _locate(customer=_id(subscription.get("customer")), subscription=subscription["id"])
    if row is None or row.stripe_subscription_id != subscription["id"]:
        return EventOutcome.IGNORED, "not the company's current subscription", getattr(row, "company_id", None)
    outcome, note = _end(row)
    return outcome, note, row.company_id


def _record_payment(row, invoice, status):
    """Create or update the invoice's Payment; a paid one is never turned back into failed. Returns (payment, created_or_changed)."""
    line = _invoice_line(invoice)
    period = line.get("period") or {}
    plan = catalog.plan_for_price(_invoice_price(line), _invoice_metadata(invoice)) or row.plan
    payment = Payment.objects.select_for_update().filter(stripe_invoice_id=invoice["id"]).first()
    if payment is not None and payment.status == PaymentStatus.PAID:
        return payment, False
    paid_at = None
    if status == PaymentStatus.PAID:
        paid_at = _ts((invoice.get("status_transitions") or {}).get("paid_at")) or timezone.now()
    fields = {
        "company_id": row.company_id, "plan": None if plan.is_free else plan, "status": status,
        "invoice_number": invoice.get("number") or "", "currency": (invoice.get("currency") or plan.currency)[:3],
        "amount_cents": max(int(invoice.get("amount_paid" if status == PaymentStatus.PAID else "amount_due") or 0), 0),
        "billing_reason": invoice.get("billing_reason") or "", "period_start": _ts(period.get("start")), "period_end": _ts(period.get("end")),
        "paid_at": paid_at, "hosted_invoice_url": (invoice.get("hosted_invoice_url") or "")[:500],
    }  # fmt: skip
    changed = payment is None or payment.status != status
    if payment is None:
        payment = Payment.objects.create(stripe_invoice_id=invoice["id"], **fields)
    else:
        for name, value in fields.items():
            setattr(payment, name, value)
        payment.save()
    return payment, changed


def _invoice(invoice, status):
    stripe_subscription = _invoice_subscription(invoice)
    if not stripe_subscription:
        return EventOutcome.IGNORED, "not a subscription invoice", None
    row = _locate(company_id=_invoice_metadata(invoice).get("company_id"), customer=_id(invoice.get("customer")), subscription=stripe_subscription)
    if row is None:
        return EventOutcome.IGNORED, "no company", None
    payment, changed = _record_payment(row, invoice, status)
    current = row.stripe_subscription_id == stripe_subscription
    if status == PaymentStatus.FAILED and payment.status == PaymentStatus.PAID:
        return EventOutcome.IGNORED, "the invoice was already paid", row.company_id
    if status == PaymentStatus.PAID:
        if current and row.status in (SubscriptionStatus.PAST_DUE, SubscriptionStatus.UNPAID):
            row.status = SubscriptionStatus.ACTIVE
            row.save(update_fields=["status", "updated_at"])
        return EventOutcome.PROCESSED, "payment recorded", row.company_id
    # A failed payment. A renewal that fails makes the subscription past due (Stripe retries the card) and the admins are told.
    renewal = invoice.get("billing_reason") != "subscription_create"
    if current and renewal and row.status in (SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING):
        row.status = SubscriptionStatus.PAST_DUE
        row.save(update_fields=["status", "updated_at"])
        notices.payment_failed(row, payment)
    elif changed and current and not renewal:
        notices.payment_failed(row, payment)
    return EventOutcome.PROCESSED, "failed payment recorded", row.company_id


HANDLERS = {
    "checkout.session.completed": _checkout_completed,
    "customer.subscription.created": _subscription_changed,
    "customer.subscription.updated": _subscription_changed,
    "customer.subscription.deleted": _subscription_deleted,
    "invoice.paid": lambda invoice: _invoice(invoice, PaymentStatus.PAID),
    "invoice.payment_succeeded": lambda invoice: _invoice(invoice, PaymentStatus.PAID),
    "invoice.payment_failed": lambda invoice: _invoice(invoice, PaymentStatus.FAILED),
}
EVENT_TYPES = sorted(HANDLERS)


# --- The entry point --------------------------------------------------------------------------------------------
def parse(payload):
    try:
        event = json.loads(payload)
    except (ValueError, UnicodeDecodeError) as exc:
        raise BadEvent("The body is not JSON.") from exc
    if not isinstance(event, dict) or event.get("object") != "event" or not isinstance(event.get("id"), str) or not event["id"]:
        raise BadEvent("The body is not a Stripe event.")
    if not isinstance((event.get("data") or {}).get("object"), dict):
        raise BadEvent("The event has no data object.")
    return event


def receive(payload, signature):
    """Verify, record once and apply one Stripe event -> "processed" | "ignored" | "duplicate".

    Raises stripe_api.SignatureError (not from Stripe), BadEvent (not an event), or the error of a failed step, in which
    case nothing was recorded and Stripe's retry will process the event again.
    """
    stripe_api.verify_signature(payload, signature)
    event = parse(payload)
    handler = HANDLERS.get(event.get("type"))
    with transaction.atomic():
        try:
            with transaction.atomic():
                record = WebhookEvent.objects.create(
                    stripe_event_id=event["id"][:100], event_type=str(event.get("type") or "")[:100], livemode=bool(event.get("livemode")),
                    outcome=EventOutcome.PROCESSED, stripe_created_at=_ts(event.get("created")),
                )  # fmt: skip
        except IntegrityError:
            return "duplicate"
        if event.get("livemode") and not settings.STRIPE_ALLOW_LIVE:
            outcome, note, company_id = EventOutcome.IGNORED, "live-mode event refused", None
        elif handler is None:
            outcome, note, company_id = EventOutcome.IGNORED, "event type not used", None
        else:
            outcome, note, company_id = handler(event["data"]["object"])
        record.outcome, record.note, record.company_id = outcome, note[:200], company_id
        record.save(update_fields=["outcome", "note", "company"])
    return outcome
