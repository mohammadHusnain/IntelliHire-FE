from rest_framework import serializers

from .models import Payment, PaymentStatus, Plan, SubscriptionStatus


class PlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = Plan
        fields = ["code", "name", "intended_for", "price_cents", "currency", "max_active_jobs", "max_cv_analyses_per_month"]


class PlanOptionSerializer(PlanSerializer):
    is_current = serializers.SerializerMethodField(help_text="The plan whose limits apply to the company now.")

    class Meta(PlanSerializer.Meta):
        fields = [*PlanSerializer.Meta.fields, "is_current"]

    def get_is_current(self, plan) -> bool:
        return plan.code == self.context.get("current_plan")


class SubscriptionStateSerializer(serializers.Serializer):
    plan = serializers.CharField(help_text="Code of the subscribed plan (it may differ from the plan in force while a payment is missing).")
    status = serializers.ChoiceField(choices=SubscriptionStatus.choices)
    status_label = serializers.CharField()
    is_paid = serializers.BooleanField(help_text="A Stripe subscription exists for the company.")
    has_billing_account = serializers.BooleanField(help_text="The company has a Stripe customer, so the billing portal can be opened.")
    current_period_end = serializers.DateTimeField(allow_null=True, help_text="When the plan renews, or ends when cancel_at_period_end is true.")
    cancel_at_period_end = serializers.BooleanField()


class UsageSerializer(serializers.Serializer):
    active_jobs = serializers.IntegerField()
    max_active_jobs = serializers.IntegerField()
    cv_analyses_this_month = serializers.IntegerField()
    max_cv_analyses_per_month = serializers.IntegerField()
    month_resets_at = serializers.DateTimeField(help_text="When the monthly CV analysis count starts again (the 1st, UTC).")


class BillingOverviewSerializer(serializers.Serializer):
    payments_ready = serializers.BooleanField(help_text="False until Stripe is set up on the server: plans and usage still show, nothing can be bought.")
    payments_message = serializers.CharField(allow_blank=True)
    can_manage = serializers.BooleanField(help_text="The caller is a company admin, who may buy and change the plan.")
    plan = PlanSerializer(help_text="The plan whose limits apply now.")
    subscription = SubscriptionStateSerializer()
    usage = UsageSerializer()
    plans = PlanOptionSerializer(many=True)


class CheckoutSerializer(serializers.Serializer):
    plan = serializers.SlugField(max_length=20, help_text="Code of a paid plan, for example pro or business.")


class RedirectSerializer(serializers.Serializer):
    url = serializers.URLField(help_text="Send the browser here: a page hosted by Stripe.")
    session_id = serializers.CharField(required=False)


class PaymentSerializer(serializers.ModelSerializer):
    reference = serializers.SerializerMethodField(help_text="Stripe's invoice number, or its invoice id when there is no number.")
    plan_name = serializers.SerializerMethodField()
    status = serializers.ChoiceField(choices=PaymentStatus.choices)

    class Meta:
        model = Payment
        fields = [
            "id", "reference", "plan_name", "status", "amount_cents", "currency", "billing_reason", "period_start", "period_end",
            "paid_at", "created_at", "hosted_invoice_url",
        ]  # fmt: skip

    def get_reference(self, payment) -> str:
        return payment.invoice_number or payment.stripe_invoice_id

    def get_plan_name(self, payment) -> str:
        return payment.plan.name if payment.plan else ""


class WebhookResultSerializer(serializers.Serializer):
    received = serializers.BooleanField()
    outcome = serializers.ChoiceField(choices=["processed", "ignored", "duplicate"])
