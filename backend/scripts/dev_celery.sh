#!/usr/bin/env bash
# Local background jobs: one Celery worker with the beat scheduler embedded (-B).
# Needs Redis running (brew services start redis). Stop with Ctrl+C.
set -euo pipefail
cd "$(dirname "$0")/.."
source .venv/bin/activate
export DJANGO_SETTINGS_MODULE=config.settings.local
exec celery -A config worker -B -l info --concurrency 2 --schedule /tmp/intellihire-celerybeat-schedule
