import os
import tempfile

os.environ.setdefault("SECRET_KEY", "test-secret-key-not-for-production")
os.environ.setdefault("FRONTEND_URL", "http://localhost:5173")

from .base import *  # noqa: E402, F403

DEBUG = False
API_DOCS_ENABLED = True

PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}

_media = tempfile.mkdtemp(prefix="intellihire-test-media-")
MEDIA_ROOT = os.path.join(_media, "public")
PRIVATE_MEDIA_ROOT = os.path.join(_media, "private")

EMAIL_PICTURES_URL = ""

CELERY_TASK_ALWAYS_EAGER = True
CELERY_TASK_EAGER_PROPAGATES = True
AI_PROVIDER = "fake"
AI_FALLBACK_PROVIDER = ""
AI_FALLBACK_MODEL = ""
AI_LAST_RESORT = ""
# Tests assume the code defaults, whatever a developer's .env selects for real use.
AI_CHAT_MODEL = "gpt-4o-mini"
AI_EVAL_MODEL = "gpt-4o"
AI_EMBED_MODEL = "text-embedding-3-small"
CELERY_BROKER_URL = "memory://"
AI_RETRY_DELAY_SECONDS = 0
# Never Stripe from a test, whatever the .env holds: the payment tests set fake keys and replace the HTTP layer.
STRIPE_SECRET_KEY = ""
STRIPE_WEBHOOK_SECRET = ""
STRIPE_ALLOW_LIVE = False
# Other modules' tests open as many jobs as they need; Module16_Payments' tests switch the plan limits on.
BILLING_ENFORCE_LIMITS = False
AI_MAX_OUTPUT_TOKENS = 1200
