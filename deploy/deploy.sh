#!/usr/bin/env bash
# 服务器部署：登录 ACR → pull 镜像 → 启动网页与调度容器
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-$(cd "$(dirname "$0")" && pwd)}"
cd "$DEPLOY_DIR"

COMPOSE="${COMPOSE:-docker compose}"
ACR_REGISTRY="${ACR_REGISTRY:-crpi-g5p50ww96ven4gi1.cn-shanghai.personal.cr.aliyuncs.com}"
IMAGE_TAG="${IMAGE_TAG:-latest}"

echo "==> Deploying from ${DEPLOY_DIR} (tag: ${IMAGE_TAG})"

if [[ ! -f .env ]]; then
  echo "ERROR: .env not found in ${DEPLOY_DIR}" >&2
  exit 1
fi

if [[ ! -f docker-compose.yml ]]; then
  echo "ERROR: docker-compose.yml not found in ${DEPLOY_DIR}" >&2
  exit 1
fi

if [[ -n "${ACR_USERNAME:-}" && -n "${ACR_PASSWORD:-}" ]]; then
  echo "==> Logging in to ACR (${ACR_REGISTRY})"
  echo "${ACR_PASSWORD}" | docker login "${ACR_REGISTRY}" -u "${ACR_USERNAME}" --password-stdin
fi

echo "==> Pulling image and starting web and scheduler containers"
export IMAGE_TAG
$COMPOSE pull
$COMPOSE up -d --remove-orphans
# Read the actual published port: Compose may load APP_PORT from .env.
published_address="$($COMPOSE port web 3003)"
APP_PORT="${published_address##*:}"
if [[ ! "$APP_PORT" =~ ^[0-9]+$ ]]; then
  echo "ERROR: cannot determine published web port" >&2
  exit 1
fi

echo "==> Waiting for health check on port ${APP_PORT}"
app_ok=0
for _ in $(seq 1 30); do
  if curl -fsS --max-time 8 "http://127.0.0.1:${APP_PORT}/api/ready" >/dev/null 2>&1; then
    app_ok=1
    break
  fi
  sleep 2
done

$COMPOSE ps

if [[ "${app_ok}" -eq 1 ]]; then
  echo "==> Waiting for scheduler heartbeat"
  worker_ok=0
  for _ in $(seq 1 30); do
    if $COMPOSE exec -T worker node --import tsx src/scripts/sync-worker-health.ts >/dev/null 2>&1; then
      worker_ok=1
      break
    fi
    sleep 2
  done
  if [[ "$worker_ok" -ne 1 ]]; then
    echo "ERROR: scheduler heartbeat check failed" >&2
    $COMPOSE logs --tail=80 worker
    exit 1
  fi
  echo "==> Health check passed (web:${APP_PORT})"
  echo "==> Deploy finished at $(date -Iseconds)"
  exit 0
fi

echo "ERROR: health check failed" >&2
$COMPOSE logs --tail=80
exit 1
