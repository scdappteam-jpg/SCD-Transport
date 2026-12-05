#!/bin/bash
set -euo pipefail

export PATH=/usr/sbin:/usr/bin:/sbin:/bin
app=/opt/scd-transport/app
service=scd-transport
compose=(docker compose -f /opt/scd-transport/deploy/compose.yml)

exec 9>/run/lock/scd-transport-deploy.lock
flock 9

previous_image=$(docker inspect --type container --format '{{.Image}}' "$service")
image_tag=$(docker inspect --type container --format '{{.Config.Image}}' "$service")

if [[ -n $(git -C "$app" status --porcelain) ]]; then
  echo 'Deployment checkout has local changes. Stopping before build.' >&2
  exit 1
fi
git -C "$app" fetch origin main
git -C "$app" merge --ff-only FETCH_HEAD
test "$(git -C "$app" rev-parse HEAD)" = "$(git -C "$app" rev-parse FETCH_HEAD)"
commit=$(git -C "$app" rev-parse HEAD)
echo "Building $commit"
"${compose[@]}" build "$service"

start_app() {
  "${compose[@]}" up --no-build --no-deps --force-recreate \
    --wait --wait-timeout 180 "$service" || return 1
  local page
  for page in index mobile; do
    curl -fsS --retry 2 --max-time 15 --resolve scd-transport.co.th:443:127.0.0.1 \
      -o /dev/null "https://scd-transport.co.th/legacy/$page.html" || return 1
  done
}

if start_app; then
  echo "Deployed $commit"
else
  echo 'Health check failed. Restoring the previous application image.' >&2
  docker image tag "$previous_image" "$image_tag"
  start_app
  echo 'Previous application image restored.' >&2
  exit 1
fi
