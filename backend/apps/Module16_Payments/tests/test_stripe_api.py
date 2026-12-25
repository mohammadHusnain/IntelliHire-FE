"""The Stripe REST client and the webhook signature check, without the network."""
import hashlib
import hmac

import pytest
import requests

from .. import stripe_api


class FakeResponse:
    def __init__(self, status, body):
        self.status_code, self._body = status, body

    def json(self):
        if isinstance(self._body, Exception):
            raise self._body
        return self._body


class TestEncoding:
    def test_nested_parameters_use_stripes_bracket_names(self):
        params = {"mode": "subscription", "line_items": [{"price": "price_1", "quantity": 1}], "metadata": {"plan": "pro"}, "skip": None, "on": True}
        assert stripe_api.encode(params) == [
            ("mode", "subscription"), ("line_items[0][price]", "price_1"), ("line_items[0][quantity]", "1"), ("metadata[plan]", "pro"), ("on", "true"),
        ]  # fmt: skip


class TestRequests:
    def test_a_post_sends_the_key_the_form_and_the_idempotency_key(self, monkeypatch, settings):
        settings.STRIPE_SECRET_KEY = "sk_test_abc"
        seen = {}

        def fake_request(method, url, data=None, headers=None, timeout=None):
            seen.update(method=method, url=url, data=data, headers=headers, timeout=timeout)
            return FakeResponse(200, {"id": "cus_1"})

        monkeypatch.setattr(requests, "request", fake_request)
        assert stripe_api.client().create_customer(name="Acme", email="hr@acme.example", company_id="c1") == {"id": "cus_1"}
        assert (seen["method"], seen["url"]) == ("POST", "https://api.stripe.com/v1/customers")
        assert seen["headers"] == {"Authorization": "Bearer sk_test_abc", "Idempotency-Key": "intellihire-customer-c1"}
        assert ("metadata[company_id]", "c1") in seen["data"] and seen["timeout"] == settings.STRIPE_TIMEOUT_SECONDS

    def test_a_get_sends_the_parameters_in_the_query(self, monkeypatch, settings):
        settings.STRIPE_SECRET_KEY = "sk_test_abc"
        seen = {}
        monkeypatch.setattr(requests, "get", lambda url, params=None, headers=None, timeout=None: (seen.update(url=url, params=params), FakeResponse(200, {"data": []}))[1])
        assert stripe_api.client().find_price("intellihire_pro_2900usd_month") is None
        assert seen["url"] == "https://api.stripe.com/v1/prices" and ("lookup_keys[0]", "intellihire_pro_2900usd_month") in seen["params"]

    def test_a_stripe_error_keeps_its_message_code_and_status(self, monkeypatch):
        error = {"error": {"type": "invalid_request_error", "code": "resource_missing", "message": "No such subscription: 'sub_x'"}}
        monkeypatch.setattr(requests, "get", lambda *a, **k: FakeResponse(404, error))
        with pytest.raises(stripe_api.StripeError) as caught:
            stripe_api.client().retrieve_subscription("sub_x")
        assert (caught.value.status, caught.value.code, caught.value.message) == (404, "resource_missing", "No such subscription: 'sub_x'")

    def test_an_error_without_a_json_body_still_raises(self, monkeypatch):
        monkeypatch.setattr(requests, "request", lambda *a, **k: FakeResponse(500, ValueError("no json")))
        with pytest.raises(stripe_api.StripeError) as caught:
            stripe_api.client().create_checkout_session({})
        assert caught.value.status == 500 and caught.value.message == "Stripe refused the request."

    def test_a_network_failure_becomes_a_stripe_error(self, monkeypatch):
        def down(*args, **kwargs):
            raise requests.ConnectionError("offline")

        monkeypatch.setattr(requests, "request", down)
        with pytest.raises(stripe_api.StripeError) as caught:
            stripe_api.client().create_portal_session({})
        assert caught.value.code == "stripe_unreachable" and caught.value.status == 0


class TestConfiguration:
    @pytest.mark.parametrize(
        "key,secret,live,problem",
        [
            ("", "whsec_x", False, "missing_secret_key"),
            ("sk_live_x", "whsec_x", False, "live_key_refused"),
            ("sk_live_x", "whsec_x", True, ""),
            ("sk_test_x", "", False, "missing_webhook_secret"),
            ("rk_test_x", "whsec_x", False, ""),
        ],
    )
    def test_what_is_missing(self, settings, key, secret, live, problem):
        settings.STRIPE_SECRET_KEY, settings.STRIPE_WEBHOOK_SECRET, settings.STRIPE_ALLOW_LIVE = key, secret, live
        assert stripe_api.config_problem() == problem


class TestSignature:
    SECRET = "whsec_unit"
    BODY = b'{"id":"evt_1","object":"event"}'

    def header(self, timestamp, secret=SECRET, body=BODY):
        digest = hmac.new(secret.encode(), f"{timestamp}.".encode() + body, hashlib.sha256).hexdigest()
        return f"t={timestamp},v1={digest}"

    def test_a_genuine_signature_passes(self):
        assert stripe_api.verify_signature(self.BODY, self.header(1000), secret=self.SECRET, now=1100) == 1000

    def test_sign_makes_what_verify_accepts(self):
        assert stripe_api.verify_signature(self.BODY, stripe_api.sign(self.BODY, self.SECRET, 2000), secret=self.SECRET, now=2000) == 2000

    def test_one_matching_signature_among_several_is_enough(self):
        header = f"t=1000,v1={'0' * 64},{self.header(1000).split(',')[1]},v0=legacy"
        assert stripe_api.verify_signature(self.BODY, header, secret=self.SECRET, now=1000) == 1000

    @pytest.mark.parametrize(
        "case",
        ["wrong secret", "changed body", "too old", "from the future", "no v1", "no timestamp", "empty", "no secret configured"],
    )
    def test_anything_else_is_refused(self, case):
        header, body, secret, now = self.header(1000), self.BODY, self.SECRET, 1000
        if case == "wrong secret":
            header = self.header(1000, secret="whsec_other")
        elif case == "changed body":
            body = self.BODY.replace(b"evt_1", b"evt_2")
        elif case == "too old":
            now = 1000 + 301
        elif case == "from the future":
            now = 1000 - 301
        elif case == "no v1":
            header = "t=1000,v0=abc"
        elif case == "no timestamp":
            header = header.split(",")[1]
        elif case == "empty":
            header = ""
        elif case == "no secret configured":
            secret = ""
        with pytest.raises(stripe_api.SignatureError):
            stripe_api.verify_signature(body, header, secret=secret, tolerance=300, now=now)
