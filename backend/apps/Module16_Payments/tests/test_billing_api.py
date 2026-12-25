"""The billing page's endpoints: plans and usage, Stripe Checkout, the billing portal and the payment history.
Test names carry the report's test case ids (Table 4.7, TC-P01 to TC-P10)."""
from datetime import timedelta

import pytest
from django.utils import timezone

from apps.common.choices import MemberRole

from .. import stripe_api
from ..models import Payment, Plan, SubscriptionStatus
from ..services import catalog, plans
from .conftest import BILLING, stripe_subscription, subscribe

pytestmark = pytest.mark.django_db


def overview(client):
    response = client.get(BILLING)
    assert response.status_code == 200, response.content
    return response.json()


class TestPlansAndUsage:
    def test_tc_p01_the_billing_page_shows_the_plans_their_limits_and_the_usage(self, admin_client, company, admin, job_factory):
        job_factory(company, admin, status="open")
        job_factory(company, admin, status="draft")
        body = overview(admin_client)
        assert [(p["code"], p["max_active_jobs"], p["max_cv_analyses_per_month"]) for p in body["plans"]] == [
            ("free", 2, 50), ("pro", 10, 500), ("business", 50, 5000)
        ]  # fmt: skip
        assert [p["intended_for"] for p in body["plans"]] == ["Trying the platform", "Small and medium companies", "Large recruiting teams"]
        assert [p["is_current"] for p in body["plans"]] == [True, False, False]
        assert body["plan"]["code"] == "free" and body["subscription"]["status"] == "active" and body["subscription"]["is_paid"] is False
        usage = body["usage"]
        assert (usage["active_jobs"], usage["max_active_jobs"], usage["cv_analyses_this_month"], usage["max_cv_analyses_per_month"]) == (1, 2, 0, 50)
        assert body["can_manage"] is True

    def test_payments_are_off_until_both_stripe_secrets_are_set(self, admin_client, settings):
        body = overview(admin_client)
        assert body["payments_ready"] is False and "STRIPE_SECRET_KEY" in body["payments_message"]
        settings.STRIPE_SECRET_KEY = "sk_test_x"
        assert "STRIPE_WEBHOOK_SECRET" in overview(admin_client)["payments_message"]
        settings.STRIPE_WEBHOOK_SECRET = "whsec_x"
        assert overview(admin_client)["payments_ready"] is True

    def test_only_test_keys_are_accepted_unless_live_mode_is_allowed(self, admin_client, settings):
        settings.STRIPE_SECRET_KEY, settings.STRIPE_WEBHOOK_SECRET = "sk_live_x", "whsec_x"
        body = overview(admin_client)
        assert body["payments_ready"] is False and "test keys" in body["payments_message"]
        assert admin_client.post(f"{BILLING}checkout/", {"plan": "pro"}, format="json").json()["code"] == "payments_not_configured"
        settings.STRIPE_ALLOW_LIVE = True
        assert overview(admin_client)["payments_ready"] is True

    def test_every_company_user_sees_the_plan_but_only_admins_may_buy_or_see_payments(self, company, member_factory, auth_client):
        recruiter = auth_client(member_factory(MemberRole.RECRUITER, company=company))
        assert overview(recruiter)["can_manage"] is False
        for path in ("checkout/", "portal/"):
            response = recruiter.post(f"{BILLING}{path}", {"plan": "pro"}, format="json")
            assert response.status_code == 403 and response.json()["detail"] == "Unauthorized access."
        assert recruiter.get(f"{BILLING}payments/").status_code == 403

    def test_a_plan_that_is_no_longer_sold_still_shows_for_the_company_on_it(self, admin_client, company):
        subscribe(company, plan="business")
        Plan.objects.filter(code="business").update(is_active=False)
        body = overview(admin_client)
        assert [p["code"] for p in body["plans"]] == ["free", "pro", "business"] and body["plan"]["code"] == "business"

    def test_the_usage_counts_completed_cv_analyses_of_this_month_only(self, admin_client, company, admin, job_factory):
        from apps.Module4_ApplicationManagement.models import Application
        from apps.Module6_CVAnalysis.models import CVAnalysis

        job = job_factory(company, admin, status="open")
        rows = []
        for n, (status, when) in enumerate([("completed", timezone.now()), ("completed", plans.month_start() - timedelta(days=1)), ("failed", timezone.now())]):
            application = Application.objects.create(job=job, reference=f"IH-B{n:05d}", full_name="Sara Malik", email=f"a{n}@example.com", phone="+923001234567", education_level="bachelor", institution="FAST", graduation_year=2020)
            rows.append(CVAnalysis(application=application, status=status, analysed_at=when))
        CVAnalysis.objects.bulk_create(rows)
        assert overview(admin_client)["usage"]["cv_analyses_this_month"] == 1


class TestCheckout:
    def test_tc_p02_subscribing_opens_a_stripe_checkout_page_for_the_plan(self, admin_client, company, stripe_keys, fake_stripe, settings):
        response = admin_client.post(f"{BILLING}checkout/", {"plan": "pro"}, format="json")
        assert response.status_code == 200, response.content
        assert response.json()["url"].startswith("https://checkout.stripe.com/")
        (customer,) = fake_stripe.params("/v1/customers")
        assert customer == {"name": company.name, "email": company.official_email, "metadata": {"company_id": str(company.pk)}}
        assert fake_stripe.calls[0][3] == f"intellihire-customer-{company.pk}"  # idempotent: a double click never makes two customers
        (session,) = [params for method, path, params, _ in fake_stripe.calls if (method, path) == ("POST", "/v1/checkout/sessions")]
        pro = Plan.objects.get(code="pro")
        assert session["mode"] == "subscription" and session["line_items"] == [{"price": pro.stripe_price_id, "quantity": 1}]
        assert session["client_reference_id"] == str(company.pk) and session["customer"] == plans.subscription_for(company).stripe_customer_id
        assert session["metadata"] == session["subscription_data"]["metadata"] == {"company_id": str(company.pk), "plan": "pro"}
        assert session["success_url"] == f"{settings.FRONTEND_URL}/company/billing?checkout=success&session_id={{CHECKOUT_SESSION_ID}}"
        assert session["cancel_url"] == f"{settings.FRONTEND_URL}/company/billing?checkout=cancelled"
        (price,) = fake_stripe.params("/v1/prices")[1:]  # [0] is the lookup that found nothing
        assert price["unit_amount"] == 2900 and price["currency"] == "usd" and price["recurring"] == {"interval": "month"}
        assert price["lookup_key"] == catalog.lookup_key(pro)

    def test_the_customer_and_the_price_are_made_once(self, admin_client, stripe_keys, fake_stripe):
        for _ in range(2):
            assert admin_client.post(f"{BILLING}checkout/", {"plan": "pro"}, format="json").status_code == 200
        assert fake_stripe.paths("POST").count("/v1/customers") == 1
        assert fake_stripe.paths("POST").count("/v1/prices") == 1 and fake_stripe.paths("POST").count("/v1/products") == 1
        assert fake_stripe.paths("POST").count("/v1/checkout/sessions") == 2

    def test_an_existing_stripe_price_is_found_by_its_lookup_key(self, admin_client, stripe_keys, fake_stripe):
        business = Plan.objects.get(code="business")
        fake_stripe.prices[catalog.lookup_key(business)] = {"id": "price_existing", "product": "prod_existing"}
        assert admin_client.post(f"{BILLING}checkout/", {"plan": "business"}, format="json").status_code == 200
        business.refresh_from_db()
        assert (business.stripe_price_id, business.stripe_product_id) == ("price_existing", "prod_existing")
        assert "/v1/prices" not in fake_stripe.paths("POST")

    @pytest.mark.parametrize("plan", ["free", "gold", ""])
    def test_only_a_paid_plan_on_sale_can_be_bought(self, admin_client, stripe_keys, fake_stripe, plan):
        response = admin_client.post(f"{BILLING}checkout/", {"plan": plan}, format="json")
        assert response.status_code == 400 and "plan" in response.json() and fake_stripe.calls == []

    def test_a_company_that_already_pays_is_sent_to_the_billing_portal(self, admin_client, company, stripe_keys, fake_stripe):
        subscribe(company, plan="pro")
        response = admin_client.post(f"{BILLING}checkout/", {"plan": "business"}, format="json")
        assert response.status_code == 409 and response.json()["code"] == "already_subscribed" and fake_stripe.calls == []

    def test_a_second_checkout_closes_the_first_page_so_only_one_can_be_paid(self, admin_client, stripe_keys, fake_stripe):
        first, second = (admin_client.post(f"{BILLING}checkout/", {"plan": plan}, format="json").json()["session_id"] for plan in ("pro", "business"))
        assert (fake_stripe.sessions[first]["status"], fake_stripe.sessions[second]["status"]) == ("expired", "open")

    @pytest.mark.parametrize("status,expected", [("active", 409), ("past_due", 409), ("incomplete", 200), ("canceled", 200)])
    def test_a_payment_whose_webhook_has_not_arrived_blocks_a_second_one(self, admin_client, company, stripe_keys, fake_stripe, status, expected):
        assert admin_client.post(f"{BILLING}checkout/", {"plan": "pro"}, format="json").status_code == 200
        customer = plans.subscription_for(company).stripe_customer_id
        fake_stripe.subscriptions["sub_new"] = stripe_subscription("sub_new", customer=customer, company=company, status=status)
        response = admin_client.post(f"{BILLING}checkout/", {"plan": "pro"}, format="json")
        assert response.status_code == expected
        assert fake_stripe.paths("POST").count("/v1/checkout/sessions") == (1 if expected == 409 else 2)

    def test_without_stripe_nothing_can_be_bought(self, admin_client, fake_stripe):
        response = admin_client.post(f"{BILLING}checkout/", {"plan": "pro"}, format="json")
        assert response.status_code == 503 and response.json()["code"] == "payments_not_configured" and fake_stripe.calls == []

    def test_a_stripe_failure_is_reported_and_leaves_no_half_made_account(self, admin_client, company, stripe_keys, fake_stripe):
        fake_stripe.failing["/v1/customers"] = stripe_api.StripeError("Stripe could not be reached. Please try again in a moment.", "stripe_unreachable")
        response = admin_client.post(f"{BILLING}checkout/", {"plan": "pro"}, format="json")
        assert response.status_code == 502 and response.json()["code"] == "stripe_error" and "could not be reached" in response.json()["detail"]
        assert plans.subscription_for(company).stripe_customer_id == ""

    def test_tc_p03_cancelling_on_the_checkout_page_leaves_the_plan_unchanged(self, admin_client, stripe_keys, fake_stripe):
        assert admin_client.post(f"{BILLING}checkout/", {"plan": "pro"}, format="json").status_code == 200
        # The administrator closes Stripe's page (or presses back): Stripe sends no completed checkout, so nothing changes.
        body = overview(admin_client)
        assert body["plan"]["code"] == "free" and body["subscription"]["is_paid"] is False and body["usage"]["max_active_jobs"] == 2
        assert body["subscription"]["has_billing_account"] is True  # the customer is kept for the next try


class TestPortal:
    def test_the_billing_portal_needs_a_billing_account(self, admin_client, stripe_keys, fake_stripe):
        response = admin_client.post(f"{BILLING}portal/")
        assert response.status_code == 409 and response.json()["code"] == "no_billing_account" and fake_stripe.calls == []

    def test_the_portal_opens_with_the_paid_plans_to_switch_between(self, admin_client, company, stripe_keys, fake_stripe, settings):
        subscribe(company, plan="pro", customer="cus_42")
        response = admin_client.post(f"{BILLING}portal/")
        assert response.status_code == 200 and response.json()["url"].startswith("https://billing.stripe.com/")
        (configuration,) = fake_stripe.params("/v1/billing_portal/configurations")[1:]
        features = configuration["features"]
        assert features["subscription_cancel"] == {"enabled": True, "mode": "at_period_end"}
        assert features["invoice_history"]["enabled"] and features["payment_method_update"]["enabled"]
        offered = [product["prices"][0] for product in features["subscription_update"]["products"]]
        assert offered == list(Plan.objects.filter(code__in=["pro", "business"]).order_by("sort_order").values_list("stripe_price_id", flat=True))
        (session,) = fake_stripe.params("/v1/billing_portal/sessions")
        assert session == {"customer": "cus_42", "return_url": f"{settings.FRONTEND_URL}/company/billing?portal=returned", "configuration": fake_stripe.portal_configurations[0]["id"]}

    def test_the_portal_configuration_is_made_once_and_then_reused(self, admin_client, company, stripe_keys, fake_stripe):
        subscribe(company)
        for _ in range(3):
            assert admin_client.post(f"{BILLING}portal/").status_code == 200
        assert fake_stripe.paths("POST").count("/v1/billing_portal/configurations") == 1
        from django.core.cache import cache

        cache.clear()  # another server process: it finds the configuration in Stripe instead of making a second one
        assert admin_client.post(f"{BILLING}portal/").status_code == 200
        assert fake_stripe.paths("POST").count("/v1/billing_portal/configurations") == 1


class TestPaymentHistory:
    def make(self, company, n, status="paid", days_ago=0):
        payment = Payment.objects.create(
            company=company, plan=Plan.objects.get(code="pro"), stripe_invoice_id=f"in_{company.pk.hex[:6]}_{n}", invoice_number=f"INV-{n:04d}",
            status=status, amount_cents=2900, currency="usd", paid_at=timezone.now() if status == "paid" else None,
            hosted_invoice_url=f"https://invoice.stripe.com/i/{n}",
        )  # fmt: skip
        Payment.objects.filter(pk=payment.pk).update(created_at=timezone.now() - timedelta(days=days_ago))
        return payment

    def test_tc_p09_the_payment_history_lists_status_and_invoice_reference_newest_first(self, admin_client, company, member_factory):
        self.make(company, 1, days_ago=60)
        self.make(company, 2, status="failed", days_ago=30)
        self.make(company, 3, days_ago=0)
        other = member_factory(MemberRole.ADMIN).company_membership.company
        self.make(other, 9)
        response = admin_client.get(f"{BILLING}payments/")
        assert response.status_code == 200
        rows = response.json()["results"]
        assert [(r["reference"], r["status"], r["plan_name"], r["amount_cents"]) for r in rows] == [
            ("INV-0003", "paid", "Pro", 2900), ("INV-0002", "failed", "Pro", 2900), ("INV-0001", "paid", "Pro", 2900)
        ]  # fmt: skip
        assert rows[0]["hosted_invoice_url"].startswith("https://invoice.stripe.com/") and response.json()["count"] == 3

    def test_an_invoice_without_a_number_shows_its_stripe_id(self, admin_client, company):
        payment = self.make(company, 1)
        Payment.objects.filter(pk=payment.pk).update(invoice_number="")
        assert admin_client.get(f"{BILLING}payments/").json()["results"][0]["reference"] == payment.stripe_invoice_id

    def test_status_of_a_paid_plan_is_reported(self, admin_client, company):
        subscribe(company, plan="business", status=SubscriptionStatus.PAST_DUE)
        body = overview(admin_client)
        assert body["subscription"]["status"] == "past_due" and body["subscription"]["status_label"] == "Past due" and body["plan"]["code"] == "business"
