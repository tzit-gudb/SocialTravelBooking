#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Safe Zero-Port-Conflict Production Deploy Script (called by GitHub Actions SSH)
# ==============================================================================
APP_DIR="${1:-$(pwd)}"
BRANCH="${2:-main}"

cd "${APP_DIR}"

if [ ! -f "infra/.env.prod" ]; then
  echo "ERROR: Missing infra/.env.prod on VPS!"
  exit 1
fi

if [ ! -f "apps/api/.env" ]; then
  echo "ERROR: Missing apps/api/.env on VPS!"
  exit 1
fi

echo "==> [1/5] Pulling latest code from origin/${BRANCH}..."
git fetch origin "${BRANCH}"
git checkout "${BRANCH}"
git reset --hard "origin/${BRANCH}"

echo "==> [2/5] Building updated Docker images (old containers keep serving)..."
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.prod build

echo "==> [3/5] Swapping containers cleanly (--remove-orphans)..."
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.prod up -d --remove-orphans

echo "==> [4/5] Running database migrations, Laravel caches & queue restart..."
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.prod exec -T api php artisan migrate --force
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.prod exec -T api php artisan optimize
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.prod exec -T queue php artisan queue:restart || true

echo "==> [5/5] Pruning dangling Docker images to protect VPS disk..."
docker image prune -f

echo "==> Deploy completed! Active containers:"
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.prod ps
