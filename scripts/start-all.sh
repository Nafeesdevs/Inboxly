#!/bin/sh
# Runs the whole app in ONE container: database migrations, then the worker and the
# web app side by side. Used on hosts with a single free service (e.g. Render).
# Locally, docker compose runs web and worker as separate containers instead.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${PORT:-3000}"

# Render sets RENDER_EXTERNAL_URL (https://<name>.onrender.com). Use it unless APP_URL is set.
if [ -z "$APP_URL" ] || [ "$APP_URL" = "http://localhost:3000" ]; then
  if [ -n "$RENDER_EXTERNAL_URL" ]; then export APP_URL="$RENDER_EXTERNAL_URL"; fi
fi

echo "[start] applying database migrations"
(cd "$ROOT/packages/db" && ./node_modules/.bin/tsx src/migrate.ts)

echo "[start] starting worker"
(cd "$ROOT/apps/worker" && exec ./node_modules/.bin/tsx src/index.ts) &
WORKER_PID=$!

echo "[start] starting web on port $PORT"
(cd "$ROOT/apps/web" && exec ./node_modules/.bin/next start -H 0.0.0.0 -p "$PORT") &
WEB_PID=$!

stop() {
  kill -TERM "$WEB_PID" "$WORKER_PID" 2>/dev/null || true
  wait "$WEB_PID" "$WORKER_PID" 2>/dev/null || true
  exit 0
}
trap stop TERM INT

# If either process exits, stop the other so the host restarts the container cleanly.
while kill -0 "$WEB_PID" 2>/dev/null && kill -0 "$WORKER_PID" 2>/dev/null; do
  sleep 5
done
echo "[start] a process exited; shutting down"
stop
