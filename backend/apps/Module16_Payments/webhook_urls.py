from django.urls import path

from . import views

# Mounted at /api/billing/ (outside /api/company/: Stripe calls it without a login)
urlpatterns = [
    path("webhook/", views.StripeWebhookView.as_view(), name="billing-stripe-webhook"),
]
