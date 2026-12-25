"""Stripe's signed webhook: verification, processing each event once, and what each event does to the records."""
import json
import time

import pytest

from apps.Module5_Foundation.models import ActivityEvent, Notification, OutboundEmail
from apps.Module6_CVAnalysis.models import CVAnalysis

from .. import stripe_api
from ..models import EventOutcome, Payment, Plan, Subscription, SubscriptionStatus, WebhookEvent
from ..services import plans
from .conftest import checkout_session, deliver, event, stripe_invoice, stripe_subscription, subscribe

pytestmark = pytest.mark.django_db


def row(company):
    return Subscription.objects.select_related("plan").get(company=company)


def kinds(user):
    return list(Notification.objects.filter(user=user).values_list("kind", flat=True))


def audit(company, event_type):
    """The one audit-log row of this type, written against the company."""
    entry = ActivityEvent.objects.get(event_type=event_type)
    assert (entry.company_id, entry.target_type, entry.target_id) == (company.pk, "company", company.pk)
    return entry


class TestSignature:
    def body(self, company):
        return event("checkout.session.completed", checkout_session(company=company, customer="cus_1", subscription="sub_1"))

    def test_tc_p04_a_webhook_with_an_invalid_signature_is_rejected(self, api_client, company, stripe_keys, fake_stripe):
        raw = json.dumps(self.body(company))
        attempts = {
            "wrong secret": stripe_api.sign(raw, "whsec_someone_else"),
            "no signature": "",
            "garbage": "not-a-signature",
            "too old (a replay)": stripe_api.sign(raw, stripe_keys.STRIPE_WEBHOOK_SECRET, timestamp=int(time.time()) - 3600),
        }
        for name, header in attempts.items():
            response = api_client.post("/api/billing/webhook/", data=raw, content_type="application/json", HTTP_STRIPE_SIGNATURE=header)
            assert response.status_code == 400 and response.json()["code"] == "invalid_signature", name
        tampered = raw.replace(str(company.pk), "00000000-0000-0000-0000-000000000000")
        response = api_client.post("/api/billing/webhook/", data=tampered, content_type="application/json", HTTP_STRIPE_SIGNATURE=stripe_api.sign(raw, stripe_keys.STRIPE_WEBHOOK_SECRET))
        assert response.status_code == 400
        assert WebhookEvent.objects.count() == 0 and fake_stripe.calls == [] and plans.subscription_for(company).plan.code == "free"

    def test_without_a_webhook_secret_the_endpoint_refuses_everything(self, api_client, company):
        response = deliver(api_client, self.body(company), secret="whsec_any")
        assert response.status_code == 503 and response.json()["code"] == "payments_not_configured"

    def test_a_signed_body_that_is_not_a_stripe_event_is_rejected(self, api_client, stripe_keys):
        for body in ("not json", json.dumps([1, 2]), json.dumps({"object": "event", "id": "evt_1"})):
            response = deliver(api_client, body)
            assert response.status_code == 400 and response.json()["code"] == "invalid_event", body
        assert WebhookEvent.objects.count() == 0


class TestActivation:
    def test_tc_p02_paying_on_checkout_activates_the_plan(self, api_client, admin_client, admin, company, stripe_keys, fake_stripe):
        fake_stripe.subscriptions["sub_1"] = stripe_subscription("sub_1", customer="cus_1", plan="pro", company=company)
        response = deliver(api_client, event("checkout.session.completed", checkout_session(company=company, customer="cus_1", subscription="sub_1")))
        assert response.status_code == 200 and response.json() == {"received": True, "outcome": "processed"}
        subscription = row(company)
        assert (subscription.plan.code, subscription.status, subscription.stripe_subscription_id, subscription.stripe_customer_id) == ("pro", "active", "sub_1", "cus_1")
        assert subscription.current_period_end is not None and subscription.cancel_at_period_end is False
        body = admin_client.get("/api/company/billing/").json()
        assert body["plan"]["code"] == "pro" and body["usage"]["max_active_jobs"] == 10 and body["subscription"]["is_paid"] is True
        assert kinds(admin) == ["billing_plan_active"]
        assert Notification.objects.get(user=admin).title == "Your company is now on the Pro plan"
        assert WebhookEvent.objects.get().outcome == EventOutcome.PROCESSED
        assert audit(company, "billing.plan_changed").metadata == {"from": "free", "to": "pro"}

    def test_tc_p05_the_same_event_delivered_twice_is_processed_once(self, api_client, admin, company, stripe_keys, fake_stripe):
        fake_stripe.subscriptions["sub_1"] = stripe_subscription("sub_1", customer="cus_1", company=company)
        body = event("checkout.session.completed", checkout_session(company=company, customer="cus_1", subscription="sub_1"))
        assert deliver(api_client, body).json()["outcome"] == "processed"
        assert deliver(api_client, body).json() == {"received": True, "outcome": "duplicate"}
        assert WebhookEvent.objects.count() == 1 and kinds(admin) == ["billing_plan_active"]
        assert fake_stripe.paths("GET").count("/v1/subscriptions/sub_1") == 1

    def test_the_subscription_created_event_can_come_first(self, api_client, company, stripe_keys, fake_stripe):
        fake_stripe.subscriptions["sub_1"] = stripe_subscription("sub_1", customer="cus_1", company=company)
        assert deliver(api_client, event("customer.subscription.created", fake_stripe.subscriptions["sub_1"])).json()["outcome"] == "processed"
        assert deliver(api_client, event("checkout.session.completed", checkout_session(company=company, customer="cus_1", subscription="sub_1"))).status_code == 200
        assert (row(company).plan.code, row(company).stripe_subscription_id) == ("pro", "sub_1")

    def test_a_plan_change_in_the_portal_is_read_from_stripe_not_from_a_late_event(self, api_client, admin, company, stripe_keys, fake_stripe):
        subscribe(company, plan="pro", customer="cus_1", subscription="sub_1")
        stale = stripe_subscription("sub_1", customer="cus_1", plan="pro", company=company)  # an old event arriving late
        fake_stripe.subscriptions["sub_1"] = stripe_subscription("sub_1", customer="cus_1", plan="business", company=company)
        assert deliver(api_client, event("customer.subscription.updated", stale)).json()["outcome"] == "processed"
        assert row(company).plan.code == "business"
        assert Notification.objects.get(user=admin).title == "Your company is now on the Business plan"

    def test_the_price_is_matched_by_its_stripe_id_first(self, api_client, company, stripe_keys, fake_stripe):
        Plan.objects.filter(code="business").update(stripe_price_id="price_live_123")
        subscribe(company, plan="pro", customer="cus_1", subscription="sub_1")
        sub = stripe_subscription("sub_1", customer="cus_1", plan="pro", price="price_live_123", company=company)
        sub["items"]["data"][0]["price"]["metadata"] = {}
        fake_stripe.subscriptions["sub_1"] = sub
        deliver(api_client, event("customer.subscription.updated", sub))
        assert row(company).plan.code == "business"

    def test_an_unknown_price_leaves_the_plan_alone(self, api_client, company, stripe_keys, fake_stripe):
        subscribe(company, plan="pro", customer="cus_1", subscription="sub_1")
        sub = stripe_subscription("sub_1", customer="cus_1", plan="pro", price="price_unknown")
        sub["items"]["data"][0]["price"].update(metadata={}, product="prod_unknown")
        fake_stripe.subscriptions["sub_1"] = sub
        assert deliver(api_client, event("customer.subscription.updated", sub)).json()["outcome"] == "ignored"
        assert row(company).plan.code == "pro"

    def test_the_api_shape_before_2025_is_understood_too(self, api_client, company, stripe_keys, fake_stripe):
        fake_stripe.subscriptions["sub_1"] = stripe_subscription("sub_1", customer="cus_1", plan="business", company=company, old_shape=True)
        deliver(api_client, event("checkout.session.completed", checkout_session(company=company, customer="cus_1", subscription="sub_1", plan="business")))
        assert row(company).plan.code == "business" and row(company).current_period_end is not None
        deliver(api_client, event("invoice.paid", stripe_invoice("in_old", customer="cus_1", subscription="sub_1", plan="business", amount=9900, old_shape=True)))
        payment = Payment.objects.get()
        assert (payment.plan.code, payment.amount_cents, payment.status) == ("business", 9900, "paid")

    def test_a_bigger_plan_starts_the_cv_analyses_that_were_waiting_for_it(self, api_client, company, admin, job_factory, stripe_keys, fake_stripe):
        from apps.Module4_ApplicationManagement.models import Application
        from apps.Module6_CVAnalysis.services.pipeline import REASON_PLAN_LIMIT

        job = job_factory(company, admin, status="open")
        application = Application.objects.create(job=job, reference="IH-W00001", full_name="Sara Malik", email="w@example.com", phone="+923001234567", education_level="bachelor", institution="FAST", graduation_year=2020)
        CVAnalysis.objects.create(application=application, failure_reason=REASON_PLAN_LIMIT, next_attempt_at=plans.next_month_start())
        fake_stripe.subscriptions["sub_1"] = stripe_subscription("sub_1", customer="cus_1", company=company)
        deliver(api_client, event("checkout.session.completed", checkout_session(company=company, customer="cus_1", subscription="sub_1")))
        assert CVAnalysis.objects.get(application=application).next_attempt_at < plans.month_start(plans.next_month_start())


class TestRenewals:
    def test_tc_p06_a_failed_renewal_marks_the_subscription_past_due_and_tells_the_admins(self, api_client, admin, company, stripe_keys, fake_stripe):
        subscribe(company, plan="pro", customer="cus_1", subscription="sub_1")
        failed = stripe_invoice("in_2", customer="cus_1", subscription="sub_1", paid=False, number="ABCD-0002")
        response = deliver(api_client, event("invoice.payment_failed", failed))
        assert response.status_code == 200 and response.json()["outcome"] == "processed"
        assert row(company).status == SubscriptionStatus.PAST_DUE
        payment = Payment.objects.get()
        assert (payment.status, payment.invoice_number, payment.amount_cents, payment.paid_at) == ("failed", "ABCD-0002", 2900, None)
        assert kinds(admin) == ["billing_payment_failed"]
        email = OutboundEmail.objects.get(kind="billing_payment_failed")
        assert email.to_email == admin.email and "billing portal" in email.body_text
        assert audit(company, "billing.payment_failed").metadata == {"invoice": "ABCD-0002"}
        # While Stripe retries the card the paid limits still apply.
        assert plans.effective_plan(row(company)).code == "pro"
        # Another failed attempt of the same renewal: recorded, but the admins are not told twice.
        deliver(api_client, event("invoice.payment_failed", failed))
        assert kinds(admin) == ["billing_payment_failed"] and Payment.objects.count() == 1

    def test_a_retry_that_succeeds_brings_the_subscription_back(self, api_client, company, stripe_keys, fake_stripe):
        subscribe(company, plan="pro", customer="cus_1", subscription="sub_1", status=SubscriptionStatus.PAST_DUE)
        Payment.objects.create(company=company, stripe_invoice_id="in_2", status="failed", amount_cents=2900)
        deliver(api_client, event("invoice.paid", stripe_invoice("in_2", customer="cus_1", subscription="sub_1")))
        payment = Payment.objects.get()
        assert payment.status == "paid" and payment.paid_at is not None and row(company).status == SubscriptionStatus.ACTIVE

    def test_a_late_failure_event_never_undoes_a_payment(self, api_client, company, stripe_keys, fake_stripe):
        subscribe(company, plan="pro", customer="cus_1", subscription="sub_1")
        deliver(api_client, event("invoice.paid", stripe_invoice("in_3", customer="cus_1", subscription="sub_1")))
        late = deliver(api_client, event("invoice.payment_failed", stripe_invoice("in_3", customer="cus_1", subscription="sub_1", paid=False)))
        assert late.json()["outcome"] == "ignored" and WebhookEvent.objects.filter(outcome="ignored").get().note == "the invoice was already paid"
        assert Payment.objects.get().status == "paid" and row(company).status == SubscriptionStatus.ACTIVE
        assert not Notification.objects.filter(kind="billing_payment_failed").exists()

    def test_invoice_paid_and_payment_succeeded_make_one_payment(self, api_client, company, stripe_keys, fake_stripe):
        subscribe(company, plan="pro", customer="cus_1", subscription="sub_1")
        invoice = stripe_invoice("in_4", customer="cus_1", subscription="sub_1", reason="subscription_create")
        deliver(api_client, event("invoice.payment_succeeded", invoice))
        deliver(api_client, event("invoice.paid", invoice))
        payment = Payment.objects.get()
        assert (payment.plan.code, payment.billing_reason, payment.currency) == ("pro", "subscription_create", "usd")
        assert payment.period_start is not None and payment.period_end > payment.period_start
        assert payment.hosted_invoice_url.startswith("https://invoice.stripe.com/")

    def test_a_status_stripe_does_not_list_here_counts_as_unpaid(self, api_client, company, stripe_keys, fake_stripe):
        subscribe(company, plan="pro", customer="cus_1", subscription="sub_1")
        fake_stripe.subscriptions["sub_1"] = stripe_subscription("sub_1", customer="cus_1", status="something_new", company=company)
        deliver(api_client, event("customer.subscription.updated", fake_stripe.subscriptions["sub_1"]))
        assert row(company).status == SubscriptionStatus.UNPAID and plans.effective_plan(row(company)).code == "free"


class TestCancellation:
    def test_tc_p07_cancelling_in_the_billing_portal_ends_the_subscription_as_stripe_reports(self, api_client, admin, company, stripe_keys, fake_stripe):
        subscribe(company, plan="pro", customer="cus_1", subscription="sub_1")
        # 1. The admin cancels in the portal: the plan runs to the end of the period.
        fake_stripe.subscriptions["sub_1"] = stripe_subscription("sub_1", customer="cus_1", company=company, cancel_at_period_end=True)
        deliver(api_client, event("customer.subscription.updated", fake_stripe.subscriptions["sub_1"]))
        assert (row(company).plan.code, row(company).cancel_at_period_end) == ("pro", True)
        # 2. The period ends and Stripe deletes the subscription: back to Free.
        ended = {**fake_stripe.subscriptions.pop("sub_1"), "status": "canceled"}
        deliver(api_client, event("customer.subscription.deleted", ended))
        subscription = row(company)
        assert (subscription.plan.code, subscription.status, subscription.stripe_subscription_id) == ("free", "active", "")
        assert subscription.stripe_customer_id == "cus_1" and subscription.ended_at is not None and subscription.cancel_at_period_end is False
        assert Notification.objects.filter(user=admin, kind="billing_plan_ended").get().title == "The Pro plan has ended"
        assert audit(company, "billing.subscription_ended").metadata == {"plan": "pro"}

    def test_renewing_before_the_end_keeps_the_plan(self, api_client, company, stripe_keys, fake_stripe):
        subscribe(company, plan="pro", customer="cus_1", subscription="sub_1")
        Subscription.objects.filter(company=company).update(cancel_at_period_end=True)
        fake_stripe.subscriptions["sub_1"] = stripe_subscription("sub_1", customer="cus_1", company=company)
        deliver(api_client, event("customer.subscription.updated", fake_stripe.subscriptions["sub_1"]))
        assert row(company).cancel_at_period_end is False and row(company).plan.code == "pro"

    def test_a_subscription_stripe_no_longer_knows_has_ended(self, api_client, company, stripe_keys, fake_stripe):
        subscribe(company, plan="pro", customer="cus_1", subscription="sub_gone")
        deliver(api_client, event("customer.subscription.updated", stripe_subscription("sub_gone", customer="cus_1", company=company)))
        assert row(company).plan.code == "free"

    def test_the_end_of_an_older_subscription_does_not_touch_the_current_one(self, api_client, company, stripe_keys, fake_stripe):
        subscribe(company, plan="business", customer="cus_1", subscription="sub_new")
        deliver(api_client, event("customer.subscription.deleted", {**stripe_subscription("sub_old", customer="cus_1"), "status": "canceled"}))
        assert (row(company).plan.code, row(company).stripe_subscription_id) == ("business", "sub_new")


class TestIgnoredAndFailed:
    def test_events_this_module_does_not_use_are_acknowledged_and_ignored(self, api_client, stripe_keys):
        response = deliver(api_client, event("customer.created", {"id": "cus_9", "object": "customer"}))
        assert response.status_code == 200 and response.json()["outcome"] == "ignored"
        assert WebhookEvent.objects.get().note == "event type not used"

    def test_events_of_an_unknown_company_are_ignored(self, api_client, stripe_keys, fake_stripe):
        session = {"id": "cs_1", "object": "checkout.session", "mode": "subscription", "client_reference_id": "not-a-uuid", "customer": "cus_x", "subscription": "sub_x", "metadata": {}}
        assert deliver(api_client, event("checkout.session.completed", session)).json()["outcome"] == "ignored"
        assert deliver(api_client, event("invoice.paid", stripe_invoice("in_x", customer="cus_x", subscription="sub_x"))).json()["outcome"] == "ignored"
        assert Payment.objects.count() == 0 and fake_stripe.calls == []

    def test_a_live_mode_event_is_refused_by_a_test_mode_server(self, api_client, company, stripe_keys, fake_stripe):
        body = event("checkout.session.completed", checkout_session(company=company, customer="cus_1", subscription="sub_1"), livemode=True)
        assert deliver(api_client, body).json()["outcome"] == "ignored"
        assert not Subscription.objects.filter(company=company).exclude(plan__code="free").exists() and fake_stripe.calls == []

    def test_when_stripe_cannot_be_reached_nothing_is_recorded_and_the_retry_works(self, api_client, company, stripe_keys, fake_stripe):
        body = event("checkout.session.completed", checkout_session(company=company, customer="cus_1", subscription="sub_1"))
        fake_stripe.failing["/v1/subscriptions/"] = stripe_api.StripeError("Stripe could not be reached.", "stripe_unreachable")
        response = deliver(api_client, body)
        assert response.status_code == 503 and WebhookEvent.objects.count() == 0
        del fake_stripe.failing["/v1/subscriptions/"]
        fake_stripe.subscriptions["sub_1"] = stripe_subscription("sub_1", customer="cus_1", company=company)
        assert deliver(api_client, body).json()["outcome"] == "processed" and row(company).plan.code == "pro"


def test_tc_p10_no_card_number_or_security_code_is_stored(api_client, company, stripe_keys, fake_stripe):
    """Events can mention a card (brand, last four digits): none of it is kept, and no table has a place for card data."""
    card = {"brand": "visa", "last4": "4242", "exp_month": 12, "exp_year": 2034, "fingerprint": "Xt5EWLLDS7FJjR1c", "number": "4242424242424242", "cvc": "123"}
    fake_stripe.subscriptions["sub_1"] = stripe_subscription("sub_1", customer="cus_1", company=company)
    session = {**checkout_session(company=company, customer="cus_1", subscription="sub_1"), "payment_method_details": {"card": card}}
    deliver(api_client, event("checkout.session.completed", session))
    deliver(api_client, event("invoice.paid", stripe_invoice("in_1", customer="cus_1", subscription="sub_1", payment_settings={"card": card}, charge={"payment_method_details": {"card": card}})))
    stored = ""
    for model in (Plan, Subscription, Payment, WebhookEvent):
        words = {word for field in model._meta.concrete_fields for word in field.name.split("_")}
        assert not words & {"card", "cvc", "cvv", "pan", "last4", "expiry", "exp"}, model
        stored += json.dumps(list(model.objects.values()), default=str)
    assert Payment.objects.count() == 1 and Subscription.objects.get(company=company).plan.code == "pro"
    for secret in ("4242", "Xt5EWLLDS7FJjR1c", "cvc", "visa"):
        assert secret not in stored, secret
