from .base import *  # noqa: F403

DEBUG = False

if not ALLOWED_HOSTS:  # noqa: F405
    raise RuntimeError("ALLOWED_HOSTS must be set in production.")

CSRF_TRUSTED_ORIGINS = env.list("CSRF_TRUSTED_ORIGINS", default=[])  # noqa: F405

SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=True)  # noqa: F405
if env.bool("USE_X_FORWARDED_PROTO", default=False):  # noqa: F405
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_HSTS_SECONDS = env.int("SECURE_HSTS_SECONDS", default=31536000)  # noqa: F405
SECURE_HSTS_INCLUDE_SUBDOMAINS = False
SECURE_HSTS_PRELOAD = False
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True

# Throttle counters must be shared across worker processes; run
# `python manage.py createcachetable` once per environment.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.db.DatabaseCache",
        "LOCATION": "django_cache",
    }
}

EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
EMAIL_HOST = env("EMAIL_HOST")  # noqa: F405
if not EMAIL_HOST:
    raise RuntimeError("EMAIL_HOST must be set in production.")
EMAIL_PORT = env.int("EMAIL_PORT", default=587)  # noqa: F405
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")  # noqa: F405
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")  # noqa: F405
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=True)  # noqa: F405
EMAIL_TIMEOUT = 10

# Background tasks need a real broker and worker; scores must come from a real provider, never the fake one.
if CELERY_TASK_ALWAYS_EAGER:  # noqa: F405
    raise RuntimeError("CELERY_TASK_ALWAYS_EAGER must be false in production.")
if AI_PROVIDER == "fake":  # noqa: F405
    raise RuntimeError("Set AI_PROVIDER to a real provider in production (the fake provider is for tests).")
_PROVIDER_KEY = {"openai": "OPENAI_API_KEY", "gemini": "GEMINI_API_KEY"}.get(AI_PROVIDER)  # noqa: F405
if _PROVIDER_KEY and not globals().get(_PROVIDER_KEY):
    raise RuntimeError(f"AI_PROVIDER={AI_PROVIDER} needs {_PROVIDER_KEY} in production.")  # noqa: F405

# The live interview talks to Gemini directly, whatever the scoring provider is, so it needs its own key.
if not GEMINI_API_KEY:  # noqa: F405
    raise RuntimeError("GEMINI_API_KEY must be set in production: the live screening and technical interviews need it.")

# Never run candidate code on the application server, whatever the .env says (base.py derives this from DEBUG there).
CODE_EXEC_ALLOW_LOCAL = False

# Several server processes need a shared channel layer or community chat messages get lost; the broker's Redis will do.
if not CHANNEL_REDIS_URL and CELERY_BROKER_URL.startswith(("redis://", "rediss://")):  # noqa: F405
    CHANNEL_LAYERS = {
        "default": {"BACKEND": "channels_redis.core.RedisChannelLayer", "CONFIG": {"hosts": [CELERY_BROKER_URL], "capacity": 500, "expiry": 15}}  # noqa: F405
    }
