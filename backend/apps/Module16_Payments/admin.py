from django.contrib import admin

from .models import Payment, Plan, Subscription, WebhookEvent


@admin.register(Plan)
class PlanAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "price_cents", "currency", "max_active_jobs", "max_cv_analyses_per_month", "is_active", "stripe_price_id")
    list_editable = ("is_active",)
    readonly_fields = ("stripe_product_id", "created_at", "updated_at")

    def save_model(self, request, obj, form, change):
        # A Stripe price cannot change its amount: a new price is made the next time the plan is bought.
        if change and {"price_cents", "currency"} & set(form.changed_data):
            obj.stripe_price_id = ""
        super().save_model(request, obj, form, change)


@admin.register(Subscription)
class SubscriptionAdmin(admin.ModelAdmin):
    """Stripe owns a paid subscription: change it in the Stripe dashboard, and the webhook brings the change here."""

    list_display = ("company", "plan", "status", "current_period_end", "cancel_at_period_end", "updated_at")
    list_filter = ("plan", "status")
    search_fields = ("company__name", "stripe_customer_id", "stripe_subscription_id")
    readonly_fields = (
        "company", "status", "stripe_customer_id", "stripe_subscription_id", "current_period_start", "current_period_end",
        "cancel_at_period_end", "ended_at", "created_at", "updated_at",
    )  # fmt: skip

    def has_add_permission(self, request):
        return False


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ("invoice_number", "company", "plan", "status", "amount_cents", "currency", "paid_at", "created_at")
    list_filter = ("status", "plan")
    search_fields = ("company__name", "invoice_number", "stripe_invoice_id")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


@admin.register(WebhookEvent)
class WebhookEventAdmin(admin.ModelAdmin):
    list_display = ("event_type", "stripe_event_id", "outcome", "note", "company", "received_at")
    list_filter = ("outcome", "event_type")
    search_fields = ("stripe_event_id",)

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
