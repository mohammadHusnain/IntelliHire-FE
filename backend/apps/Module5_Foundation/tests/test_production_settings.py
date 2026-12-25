import os
import subprocess
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[3]
BASE_ENV = {
    "DJANGO_SETTINGS_MODULE": "config.settings.production",
    "SECRET_KEY": "x" * 50,
    "DATABASE_URL": "postgres://u:p@localhost/db",
    "FRONTEND_URL": "https://app.example",
    "ALLOWED_HOSTS": "api.example",
    "EMAIL_HOST": "smtp.example",
    "AI_PROVIDER": "openai",
    "OPENAI_API_KEY": "sk-test",
    "GEMINI_API_KEY": "g-test",
    "CELERY_TASK_ALWAYS_EAGER": "false",
}


def start(**overrides):
    env = {**os.environ, **BASE_ENV, **overrides}
    return subprocess.run([sys.executable, "-I", "-c", "import sys; sys.path.insert(0, '.'); import config.settings.production"], cwd=BACKEND, env=env, capture_output=True, text=True)


def test_a_complete_production_setup_starts():
    assert start().returncode == 0


def test_gemini_as_the_scoring_provider_starts_too():
    assert start(AI_PROVIDER="gemini", OPENAI_API_KEY="").returncode == 0


@pytest.mark.parametrize(
    "overrides,message",
    [
        ({"CELERY_TASK_ALWAYS_EAGER": "true"}, "CELERY_TASK_ALWAYS_EAGER"),
        ({"AI_PROVIDER": "fake"}, "fake provider"),
        ({"OPENAI_API_KEY": ""}, "OPENAI_API_KEY"),
        ({"AI_PROVIDER": "gemini", "GEMINI_API_KEY": ""}, "GEMINI_API_KEY"),
        ({"GEMINI_API_KEY": ""}, "live screening and technical interviews"),
    ],
)
def test_production_refuses_to_start_with_unsafe_background_or_ai_settings(overrides, message):
    result = start(**overrides)
    assert result.returncode != 0 and message in result.stderr


def value_of(expression, **overrides):
    env = {**os.environ, **BASE_ENV, "STRIPE_SECRET_KEY": "", "STRIPE_WEBHOOK_SECRET": "", "CHANNEL_REDIS_URL": "", "CELERY_BROKER_URL": "redis://broker:6379/0", **overrides}
    if "BILLING_ENFORCE_LIMITS" not in overrides:
        env.pop("BILLING_ENFORCE_LIMITS", None)
    code = f"import sys; sys.path.insert(0, '.'); import config.settings.production as s; print({expression})"
    result = subprocess.run([sys.executable, "-I", "-c", code], cwd=BACKEND, env=env, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    return result.stdout.strip()


def test_candidate_code_never_runs_on_a_production_server():
    assert value_of("s.CODE_EXEC_ALLOW_LOCAL", DEBUG="True", CODE_EXEC_ALLOW_LOCAL="True") == "False"


def test_chat_uses_the_brokers_redis_unless_it_has_its_own():
    hosts = "s.CHANNEL_LAYERS['default']['CONFIG']['hosts'][0]"
    assert value_of(hosts) == "redis://broker:6379/0"
    assert value_of(hosts, CHANNEL_REDIS_URL="redis://chat:6379/1") == "redis://chat:6379/1"


def test_plan_limits_need_a_way_to_upgrade_unless_set_explicitly():
    stripe = {"STRIPE_SECRET_KEY": "sk_test_x", "STRIPE_WEBHOOK_SECRET": "whsec_x"}
    assert value_of("s.BILLING_ENFORCE_LIMITS") == "False"
    assert value_of("s.BILLING_ENFORCE_LIMITS", **stripe) == "True"
    assert value_of("s.BILLING_ENFORCE_LIMITS", BILLING_ENFORCE_LIMITS="True") == "True"
    assert value_of("s.BILLING_ENFORCE_LIMITS", BILLING_ENFORCE_LIMITS="False", **stripe) == "False"
