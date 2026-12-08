#!/usr/bin/env bash
# Runs a command with TEST_DATABASE_URL pointing at a throw-away PostgreSQL container.
#   scripts/with-test-db.sh npm test
# Uses the same major version as production. The container is always removed afterwards.
set -euo pipefail
NAME="sbt-test-pg-$$"
cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT
# A fresh random password for every run: nothing secret-looking is stored in the repository.
DB_PASSWORD="$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')"
docker run -d --name "$NAME" -e POSTGRES_PASSWORD="$DB_PASSWORD" -p 127.0.0.1::5432 postgres:16 >/dev/null

# Wait until the FINAL server accepts connections over TCP.
# The official image first starts a temporary server that listens only on a local socket, runs its init
# steps, stops it, and then starts the real server. Plain `pg_isready` (socket) succeeds against the
# temporary one, so tests started right after it hit "ECONNREFUSED". `-h 127.0.0.1` forces TCP, which
# the temporary server does not offer.
ready=0
for i in $(seq 1 90); do
  if docker exec "$NAME" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
[ "$ready" = 1 ] || { echo "PostgreSQL did not start" >&2; docker logs "$NAME" 2>&1 | tail -20 >&2; exit 1; }

PORT=$(docker port "$NAME" 5432/tcp | head -1 | sed 's/.*://')

# Also prove the published port is reachable from here. If Jenkins itself runs inside a container,
# 127.0.0.1 is not the Docker host and this fails with a clear message instead of 80 confusing test errors.
reach=0
for i in $(seq 1 30); do
  if (exec 3<>"/dev/tcp/127.0.0.1/${PORT}") 2>/dev/null; then reach=1; break; fi
  sleep 1
done
if [ "$reach" != 1 ]; then
  echo "PostgreSQL is running, but 127.0.0.1:${PORT} is not reachable from this machine." >&2
  echo "If Jenkins runs inside a Docker container, 127.0.0.1 is the container, not the Docker host." >&2
  echo "Run Jenkins on the host, or share the host network (docker run --network host), then retry." >&2
  exit 1
fi

export TEST_DATABASE_URL="postgres://postgres:${DB_PASSWORD}@127.0.0.1:${PORT}/postgres"
"$@"
