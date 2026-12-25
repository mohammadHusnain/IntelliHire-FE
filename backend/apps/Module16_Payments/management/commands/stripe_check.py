"""Check the Stripe set-up and prepare Stripe for the plans: `python manage.py stripe_check`.

It reports what is missing, then (with a test key) makes the Pro and Business prices and the billing portal settings in
Stripe, so the first real checkout does not have to. Running it again changes nothing.
"""
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from ... import stripe_api
from ...models import FREE, Plan
from ...services import catalog, plans
from ...services.webhooks import EVENT_TYPES


class Command(BaseCommand):
    help = "Check the Stripe keys and create the plan prices and billing portal settings in Stripe (test mode)."

    def handle(self, *args, **options):
        plans.ensure_default_plans()
        problem = stripe_api.config_problem()
        if problem == "missing_secret_key":
            raise CommandError(stripe_api.PROBLEM_MESSAGES[problem] + " Copy the secret key from https://dashboard.stripe.com/test/apikeys into backend/.env.")
        if problem == "live_key_refused":
            raise CommandError(stripe_api.PROBLEM_MESSAGES[problem])
        api = stripe_api.client()
        try:
            for plan in Plan.objects.filter(is_active=True).exclude(code=FREE):
                self.stdout.write(f"  {plan.name}: price {catalog.ensure_price(plan, api)}")
            self.stdout.write(f"  Billing portal configuration: {catalog.ensure_portal_configuration(api)}")
        except stripe_api.StripeError as exc:
            raise CommandError(f"Stripe refused: {exc.message}") from exc
        self.stdout.write(self.style.SUCCESS("Stripe is reachable and the plans are ready."))
        if problem == "missing_webhook_secret":
            self.stdout.write(self.style.WARNING("STRIPE_WEBHOOK_SECRET is empty, so no payment can activate a plan yet."))
        self.stdout.write(
            "\nWebhook: Stripe must send these events to /api/billing/webhook/:\n  " + ", ".join(EVENT_TYPES) + "\n"
            "On this computer run (Stripe CLI):\n"
            f"  stripe listen --events {','.join(EVENT_TYPES)} --forward-to localhost:8000/api/billing/webhook/\n"
            "and put the whsec_... secret it prints into STRIPE_WEBHOOK_SECRET.\n"
            f"Test card: 4242 4242 4242 4242, any future date, any CVC. Billing page: {settings.FRONTEND_URL}/company/billing"
        )  # fmt: skip
