#!/usr/bin/env bash
# Runs a command with TEST_DATABASE_URL pointing at a throw-away PostgreSQL container.
#   scripts/with-test-db.sh npm test
# Uses the same major version as production. The container is always removed afterwards.
set -euo pipefail
NAME="sbt-test-pg-$$"
cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=ci-only -p 127.0.0.1::5432 postgres:16 >/dev/null
for i in $(seq 1 60); do
  docker exec "$NAME" pg_isready -U postgres >/dev/null 2>&1 && break
  sleep 1
  [ "$i" = 60 ] && { echo "PostgreSQL did not start" >&2; exit 1; }
done
PORT=$(docker port "$NAME" 5432/tcp | head -1 | sed 's/.*://')
export TEST_DATABASE_URL="postgres://postgres:ci-only@127.0.0.1:${PORT}/postgres"
"$@"
