# Module 16 — Subscriptions and payments (Stripe, test mode)

"Module 15: Subscription and Payment Module" in the FYP-II report (FR-100 to FR-105, NFR-13, UC-17, test cases TC-P01 to TC-P10).

Django app label `payments` · company API under `/api/company/billing/…` (JWT: every company user may see the plan and usage, only a company admin may buy, open the portal or see payments) · Stripe webhook at `POST /api/billing/webhook/` (no login: the Stripe signature is the proof).

A company is on a plan. Free needs no payment; Pro and Business are monthly Stripe subscriptions. The admin chooses a plan on the billing page, pays on Stripe's hosted Checkout page and comes back; Stripe tells the server through a signed webhook, and only then does the plan change. Changing, renewing or cancelling the plan, changing the card and seeing invoices happen in Stripe's billing portal.

| Plan | Active jobs | CV analyses a month | Price (editable in the admin) | Intended for |
|---|---|---|---|---|
| Free | 2 | 50 | — | Trying the platform |
| Pro | 10 | 500 | $29 | Small and medium companies |
| Business | 50 | 5,000 | $99 | Large recruiting teams |

| Area | Where |
|---|---|
| Models: `Plan`, `Subscription` (one per company), `Payment` (one per Stripe invoice), `WebhookEvent` (each event handled) | `models.py`, `migrations/` (`0002` adds the three plans) |
| The Stripe REST calls and the webhook signature check (no SDK) | `stripe_api.py` |
| Which plan applies, usage, month boundaries | `services/plans.py` |
| The limits: open jobs (Module 3 publish and reopen), CV analyses (Module 6 pipeline), releasing waiting CVs after an upgrade | `services/limits.py` |
| Stripe prices and the billing portal configuration, made on first use | `services/catalog.py` |
| Checkout and portal sessions | `services/checkout.py` |
| Webhook events to records | `services/webhooks.py` |
| In-app notifications and emails to the company admins | `services/notices.py` |
| API | `views.py`, `serializers.py`, `urls.py`, `webhook_urls.py` |
| Set-up check: `python manage.py stripe_check` | `management/commands/stripe_check.py` |
| Tests (Stripe is replaced by `FakeStripe`; nothing reaches the network) | `tests/` |

Rules worth knowing
- **Card data never reaches Intelli-Hire.** The card is typed on Stripe's page. No table has a column for card data, and the webhook payload (which can name the customer) is not stored: `WebhookEvent` keeps the event id, type and outcome only (TC-P10).
- **Only the webhook grants a plan.** Coming back to `/company/billing?checkout=success` changes nothing; the page waits until the overview shows the paid plan. A closed tab or a forged link cannot give a plan.
- **Every webhook is verified and processed once.** The `Stripe-Signature` header is an HMAC-SHA256 of `"<timestamp>.<raw body>"` with `STRIPE_WEBHOOK_SECRET`; a wrong one, or one older than `STRIPE_WEBHOOK_TOLERANCE_SECONDS` (5 minutes, against replays), is refused with 400. The event id is stored in the same transaction as its effects, so a repeated delivery is acknowledged as `duplicate` and changes nothing; a failure rolls both back and Stripe's retry processes it again.
- **Order does not matter.** For a subscription event the subscription is read again from Stripe, so a late old event cannot undo a newer change; a paid invoice is never turned back into a failed one. Both Stripe API shapes are read (the period and the invoice's subscription moved in the 2025-03-31 API version).
- **Events used:** `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_succeeded`, `invoice.payment_failed`. Others are acknowledged and ignored, and so is a live-mode event while `STRIPE_ALLOW_LIVE` is off.
- **Statuses.** Active and trial use the plan's limits. A failed renewal makes the subscription *past due*: the admins get a notification and an email, and the paid limits stay while Stripe retries the card; a later successful payment makes it active again. Unpaid, incomplete and paused fall back to Free's limits. When Stripe ends the subscription (cancelled in the portal at the period end, or after the last retry) the company is back on Free; jobs that are already open stay open.
- **Plan limits (FR-104).** Publishing, creating-and-publishing and reopening a job are refused with **402** and code `plan_limit` when the company already has its plan's number of open jobs (drafts and closed jobs do not count); the company's subscription row is locked while counting, so two jobs opened at once cannot both take the last place. A CV over the month's limit is not lost: it stays queued with the reason "Waiting: the plan's monthly CV analysis limit was reached" until the 1st (UTC), or until a bigger plan is active, which starts the waiting CVs at once. `BILLING_ENFORCE_LIMITS` is on by default once both Stripe secrets are set (without them nobody could upgrade) and off in the test settings so other modules' tests are not limited; this module's tests switch it on.
- **One payable page per company.** Opening Checkout expires the company's earlier open Checkout pages and is refused (409 `already_subscribed`) when Stripe already has a running subscription for it, so two tabs cannot be billed twice.
- **Test mode only.** A key that does not start with `sk_test_` or `rk_test_` is refused unless `STRIPE_ALLOW_LIVE=true`.
- **Nothing to set up in the Stripe dashboard.** The first checkout makes each paid plan's product and monthly price (found again by its lookup key, so never twice); the first portal visit makes a portal configuration offering the paid plans. Changing a plan's price in the admin clears its Stripe price id, so a new price is made.

Setting it up on your computer (test mode)
1. Create a free Stripe account, stay in **Test mode**, and copy the secret key from https://dashboard.stripe.com/test/apikeys.
2. In `backend/.env`: `STRIPE_SECRET_KEY=sk_test_...`
3. Install the Stripe CLI and run `stripe listen --forward-to localhost:8000/api/billing/webhook/`. Put the `whsec_...` secret it prints into `backend/.env` as `STRIPE_WEBHOOK_SECRET=whsec_...` and restart the server.
4. `python manage.py migrate`, then `python manage.py stripe_check` (it checks the keys and prepares the prices and the portal).
5. Sign in as a company admin, open **Billing**, choose Pro, and pay with the test card `4242 4242 4242 4242`, any future date and any CVC. The page shows Pro within a few seconds, and the payment appears in the history.

A failed renewal is covered by the automated tests (TC-P06). To see one by hand, save the card `4000 0000 0000 0341` in the billing portal (it can be saved, but every charge on it fails) and have Stripe bill the subscription again from the Stripe dashboard: the page then shows *Past due* and the admins are told.

Honest limits: the REST client has been exercised against a stand-in for Stripe (`tests/conftest.py`), not against Stripe itself; prices are monthly only and in US dollars; there are no trials, coupons or taxes; usage-based billing is not used (the CV limit is a cap, not a meter).

Run only this module's tests: `python -m pytest apps/Module16_Payments`
