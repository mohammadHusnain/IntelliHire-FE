"""What the company administrators are told: an in-app notification for each change, and an email when money is at stake."""
from apps.common.choices import MemberRole, UserStatus
from apps.common.email_design import button, compose, site_url, text, ticket, tiles
from apps.common.mail import send_email_on_commit
from apps.Module5_Foundation.events import log_event
from apps.Module5_Foundation.notifications import notify_many

LINK = "/company/billing"


def _admins(company_id):
    from apps.Module1_Authentication.models import User

    return list(
        User.objects.filter(
            company_membership__company_id=company_id, company_membership__role=MemberRole.ADMIN,
            company_membership__is_active=True, status=UserStatus.ACTIVE,
        )
    )  # fmt: skip


def _tell(company_id, kind, title, body, email_subject=None, picture="", details=None):
    admins = _admins(company_id)
    notify_many(admins, kind, title, body, link=LINK)
    if email_subject:
        for admin in admins:
            send_email_on_commit(
                to=admin.email, subject=email_subject, kind=kind,
                **compose(
                    picture=picture, heading=title, name=admin.full_name, preview=body,
                    blocks=[text(body), details, button("Open the billing page", site_url(LINK))],
                    reason="You received this email because you are an administrator of your company on IntelliHire.",
                ),
            )  # fmt: skip


def plan_changed(subscription, old_plan):
    plan = subscription.plan
    log_event(
        "billing.plan_changed", company=subscription.company_id, target_type="company", target_id=subscription.company_id, summary=f"Plan changed: {old_plan.name} to {plan.name}",
        metadata={"from": old_plan.code, "to": plan.code},
    )  # fmt: skip
    _tell(
        subscription.company_id, "billing_plan_active", f"Your company is now on the {plan.name} plan",
        f"Up to {plan.max_active_jobs} active jobs and {plan.max_cv_analyses_per_month} CV analyses a month.",
    )  # fmt: skip


def payment_failed(subscription, payment):
    log_event(
        "billing.payment_failed", company=subscription.company_id, target_type="company", target_id=subscription.company_id, summary=f"Renewal payment failed for the {subscription.plan.name} plan",
        metadata={"invoice": payment.invoice_number or payment.stripe_invoice_id},
    )  # fmt: skip
    _tell(
        subscription.company_id, "billing_payment_failed", "A subscription payment failed",
        f"Stripe could not take the payment for the {subscription.plan.name} plan, so the subscription is past due. "
        "Stripe will try the card again. Update the card in the billing portal to keep the plan.",
        email_subject="Your IntelliHire subscription payment failed",
        picture="payment-failed",
        details=ticket(f"{subscription.plan.name} plan", "The last payment did not go through", ("Status", "Past due"), ("Invoice", payment.invoice_number)),
    )  # fmt: skip


def subscription_ended(subscription, old_plan):
    log_event(
        "billing.subscription_ended", company=subscription.company_id, target_type="company", target_id=subscription.company_id, summary=f"The {old_plan.name} plan ended",
        metadata={"plan": old_plan.code},
    )  # fmt: skip
    _tell(
        subscription.company_id, "billing_plan_ended", f"The {old_plan.name} plan has ended",
        "The company is on the Free plan now. Jobs that are already open stay open.",
        email_subject=f"Your IntelliHire {old_plan.name} plan has ended",
        picture="plan-ended",
        details=tiles(("Previous plan", old_plan.name), ("Plan now", "Free")),
    )  # fmt: skip
