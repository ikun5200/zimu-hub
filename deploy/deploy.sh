#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "缺少 .env，请先：cp .env.example .env 并修改管理员密码/密钥"
  exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

export COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-zimu-hub}"

IMAGE="${IMAGE:-ghcr.io/ikun5200/zimu-hub:latest}"
MIRROR_IMAGE="${MIRROR_IMAGE:-ghcr.nju.edu.cn/ikun5200/zimu-hub:latest}"
CONTAINER="zimu-hub"
HOST_PORT="${HOST_PORT:-3040}"

echo "==> 记录旧镜像"
OLD_IDS=$(
  docker images --no-trunc --format '{{.ID}} {{.Repository}}:{{.Tag}}' \
    | awk '$2 ~ /zimu-hub/ {print $1}' \
    | sort -u || true
)
if [ -n "$OLD_IDS" ]; then
  echo "$OLD_IDS"
else
  echo "（无旧镜像）"
fi

pull_and_up() {
  local img="$1"
  echo "==> 拉取 $img"
  if command -v timeout >/dev/null 2>&1; then
    timeout "${PULL_TIMEOUT:-300}" docker pull "$img" || return 1
  else
    docker pull "$img" || return 1
  fi
  echo "==> 启动容器"
  IMAGE="$img" docker compose up -d --remove-orphans --pull never || return 1
}

if ! pull_and_up "$IMAGE"; then
  echo "!! $IMAGE 拉取/启动失败，尝试镜像加速源：$MIRROR_IMAGE"
  pull_and_up "$MIRROR_IMAGE"
fi

echo "==> 等待健康检查"
HEALTHY=0
for _ in $(seq 1 30); do
  STATUS=$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$CONTAINER" 2>/dev/null || echo "missing")
  if [ "$STATUS" = "healthy" ]; then
    echo "容器状态：healthy"
    HEALTHY=1
    break
  fi
  sleep 2
done
if [ "$HEALTHY" != "1" ]; then
  echo "!! 容器未在 60 秒内变为 healthy，当前状态：${STATUS:-unknown}"
  docker logs --tail 40 "$CONTAINER" 2>/dev/null || true
fi

NEW_ID=$(docker inspect --format='{{.Image}}' "$CONTAINER" 2>/dev/null || true)
echo "==> 新镜像 ID：${NEW_ID:-unknown}"

if [ -n "$OLD_IDS" ] && [ -n "$NEW_ID" ]; then
  while IFS= read -r id; do
    [ -z "$id" ] && continue
    if [ "$id" != "$NEW_ID" ]; then
      echo "==> 删除旧镜像 $id"
      docker image rm "$id" >/dev/null 2>&1 || true
    fi
  done <<< "$OLD_IDS"
fi

# 只清理悬空镜像，不碰其他项目的镜像
docker images --filter "dangling=true" --format '{{.ID}}' | while IFS= read -r id; do
  [ -n "$id" ] && docker image rm "$id" >/dev/null 2>&1 || true
done

echo "==> 验证站点"
OK=0
for _ in $(seq 1 15); do
  if curl -fsS "http://127.0.0.1:${HOST_PORT}/api/sources" >/dev/null 2>&1; then
    echo "OK: http://192.168.31.88:${HOST_PORT}"
    OK=1
    break
  fi
  sleep 2
done
if [ "$OK" != "1" ]; then
  echo "!! 站点健康检查未通过，请查看：docker logs ${CONTAINER}"
  docker logs --tail 60 "$CONTAINER" 2>/dev/null || true
  exit 1
fi

echo "==> 当前容器"
docker compose ps
echo "==> 磁盘占用"
docker system df
