"""Company subscription plans and their payments (Stripe, test mode).

Four tables: Plan (what can be bought and its limits), Subscription (one per company: the plan in force and its Stripe
state), Payment (one per Stripe invoice) and WebhookEvent (each Stripe event handled, so a repeat is processed once).
No card data is stored anywhere: the card is typed on Stripe's page and only Stripe's ids come back.
"""
import uuid

from django.db import models

from apps.common.constraints import enum_check

FREE = "free"


class Plan(models.Model):
    """A plan a company can be on. `free` needs no payment; the others are monthly Stripe prices."""

    code = models.SlugField(max_length=20, unique=True)
    name = models.CharField(max_length=50)
    intended_for = models.CharField(max_length=120, blank=True)
    price_cents = models.PositiveIntegerField(default=0, help_text="Monthly price in the smallest unit of the currency (cents).")
    currency = models.CharField(max_length=3, default="usd")
    max_active_jobs = models.PositiveIntegerField(help_text="Jobs that may be open at the same time.")
    max_cv_analyses_per_month = models.PositiveIntegerField(help_text="CV analyses completed in one calendar month (UTC).")
    sort_order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True, help_text="Inactive plans cannot be bought; companies already on one keep it.")
    stripe_product_id = models.CharField(max_length=100, blank=True)
    stripe_price_id = models.CharField(max_length=100, blank=True, help_text="Filled in automatically the first time the plan is bought.")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sort_order", "price_cents"]
        constraints = [
            models.CheckConstraint(condition=~models.Q(code=FREE) | models.Q(price_cents=0), name="plan_free_costs_nothing"),
            models.CheckConstraint(condition=models.Q(code=FREE) | models.Q(price_cents__gt=0), name="plan_paid_has_a_price"),
            models.CheckConstraint(condition=models.Q(currency__regex=r"^[a-z]{3}$"), name="plan_currency_iso"),
        ]

    @property
    def is_free(self):
        return self.code == FREE

    def __str__(self):
        return self.name


class SubscriptionStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    TRIALING = "trialing", "Trial"
    PAST_DUE = "past_due", "Past due"
    UNPAID = "unpaid", "Unpaid"
    INCOMPLETE = "incomplete", "Waiting for the first payment"
    PAUSED = "paused", "Paused"


# The plan's limits apply in these states. Past due keeps them while Stripe retries the card; the others fall back to Free.
IN_GOOD_STANDING = (SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING, SubscriptionStatus.PAST_DUE)


class Subscription(models.Model):
    """The company's plan. A company without Stripe is on Free (status active, no Stripe ids)."""

    Status = SubscriptionStatus

    company = models.OneToOneField("companies.Company", on_delete=models.CASCADE, related_name="subscription")
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT, related_name="subscriptions")
    status = models.CharField(max_length=20, choices=SubscriptionStatus.choices, default=SubscriptionStatus.ACTIVE)
    stripe_customer_id = models.CharField(max_length=100, blank=True)
    stripe_subscription_id = models.CharField(max_length=100, blank=True)
    current_period_start = models.DateTimeField(null=True, blank=True)
    current_period_end = models.DateTimeField(null=True, blank=True)
    cancel_at_period_end = models.BooleanField(default=False)
    ended_at = models.DateTimeField(null=True, blank=True, help_text="When the last paid subscription ended.")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            enum_check("status", SubscriptionStatus, "subscription_status_valid"),
            models.UniqueConstraint(fields=["stripe_customer_id"], condition=~models.Q(stripe_customer_id=""), name="subscription_customer_unique"),
            models.UniqueConstraint(fields=["stripe_subscription_id"], condition=~models.Q(stripe_subscription_id=""), name="subscription_stripe_unique"),
        ]

    @property
    def in_good_standing(self):
        return self.status in IN_GOOD_STANDING

    def __str__(self):
        return f"{self.company} on {self.plan} ({self.status})"


class PaymentStatus(models.TextChoices):
    PAID = "paid", "Paid"
    FAILED = "failed", "Failed"


class Payment(models.Model):
    """One Stripe invoice of the company's subscription: the first payment and every renewal."""

    Status = PaymentStatus

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    company = models.ForeignKey("companies.Company", on_delete=models.CASCADE, related_name="payments")
    plan = models.ForeignKey(Plan, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    stripe_invoice_id = models.CharField(max_length=100, unique=True)
    invoice_number = models.CharField(max_length=100, blank=True, help_text="Stripe's invoice number: the reference shown to the company.")
    status = models.CharField(max_length=10, choices=PaymentStatus.choices)
    amount_cents = models.PositiveIntegerField(default=0)
    currency = models.CharField(max_length=3, default="usd")
    billing_reason = models.CharField(max_length=40, blank=True)
    period_start = models.DateTimeField(null=True, blank=True)
    period_end = models.DateTimeField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    hosted_invoice_url = models.URLField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["company", "-created_at"], name="payment_company_recent_idx")]
        constraints = [enum_check("status", PaymentStatus, "payment_status_valid")]

    def __str__(self):
        return f"{self.invoice_number or self.stripe_invoice_id} ({self.status})"


class EventOutcome(models.TextChoices):
    PROCESSED = "processed", "Processed"
    IGNORED = "ignored", "Ignored"


class WebhookEvent(models.Model):
    """A Stripe event that was handled. The unique event id is what makes a repeated delivery a no-op.

    Only the id, type and outcome are kept: the payload itself (which can hold a customer's name and email) is not stored.
    """

    stripe_event_id = models.CharField(max_length=100, unique=True)
    event_type = models.CharField(max_length=100)
    livemode = models.BooleanField(default=False)
    outcome = models.CharField(max_length=10, choices=EventOutcome.choices)
    note = models.CharField(max_length=200, blank=True)
    company = models.ForeignKey("companies.Company", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    stripe_created_at = models.DateTimeField(null=True, blank=True)
    received_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-received_at"]
        constraints = [enum_check("outcome", EventOutcome, "webhookevent_outcome_valid")]

    def __str__(self):
        return f"{self.event_type} {self.stripe_event_id} ({self.outcome})"
