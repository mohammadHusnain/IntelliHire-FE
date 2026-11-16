#!/usr/bin/env bash
# Local background jobs: one Celery worker with the beat scheduler embedded (-B).
# Needs Redis running (brew services start redis). Stop with Ctrl+C.
# Threads, not the default process pool: on macOS the process pool can crash while replacing a process after a task
# time limit ("Broken pipe"), which leaves a worker that looks alive but runs nothing. The jobs wait on network calls
# (Gemini, email), each with its own timeout, so threads suit them; thread pools do not enforce task time limits.
set -euo pipefail
cd "$(dirname "$0")/.."
source .venv/bin/activate
export DJANGO_SETTINGS_MODULE=config.settings.local
exec celery -A config worker -B -l info --pool threads --concurrency 4 --schedule /tmp/intellihire-celerybeat-schedule
