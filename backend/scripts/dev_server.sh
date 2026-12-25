#!/usr/bin/env bash
# Local API server on ASGI (uvicorn), so the live interview WebSocket (/ws/interviews/live/) works.
# `python manage.py runserver` serves HTTP only and cannot run a live interview.
set -euo pipefail
cd "$(dirname "$0")/.."
source .venv/bin/activate
export DJANGO_SETTINGS_MODULE=config.settings.local
exec uvicorn config.asgi:application --host 127.0.0.1 --port 8000 --reload --reload-dir apps --reload-dir config
