from django.urls import path

from . import views

# Mounted at /api/company/billing/
urlpatterns = [
    path("", views.BillingOverviewView.as_view(), name="billing-overview"),
    path("checkout/", views.CheckoutView.as_view(), name="billing-checkout"),
    path("portal/", views.PortalView.as_view(), name="billing-portal"),
    path("payments/", views.PaymentListView.as_view(), name="billing-payments"),
]
