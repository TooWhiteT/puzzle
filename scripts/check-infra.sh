#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
python3 scripts/dev-secrets.py
compose=(docker compose -f deploy/compose.yaml -f deploy/compose.dev.yaml)
"${compose[@]}" config --quiet
"${compose[@]}" up -d --wait postgres redis mailpit
"${compose[@]}" exec -T postgres psql -U puzzle -d puzzle_platform -v ON_ERROR_STOP=1 -c 'SELECT 1 AS bootstrap_smoke;'
"${compose[@]}" exec -T redis sh -c 'REDISCLI_AUTH="$(cat /run/secrets/redis_password)" redis-cli ping' | grep -qx PONG
curl --fail --silent --show-error http://127.0.0.1:8025/readyz
printf '\nPostgreSQL, Redis and Mailpit smoke checks passed.\n'
