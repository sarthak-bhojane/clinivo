#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
cd "$SCRIPT_DIR"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is not installed or is not available in PATH."
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  echo "Docker Desktop is not running. Start it and run this script again."
  exit 1
fi

echo "Starting Qdrant and Gemini-powered Clinivolve..."
docker compose up --build -d qdrant api

echo "Waiting for Qdrant..."
for attempt in $(seq 1 30); do
  if curl --fail --silent http://localhost:6333/healthz >/dev/null 2>&1; then
    echo "Qdrant is healthy."
    break
  fi

  if [ "$attempt" -eq 30 ]; then
    echo "Qdrant did not become healthy in time."
    docker compose ps
    docker compose logs --tail 50 qdrant
    exit 1
  fi

  sleep 2
done

echo "Loading demo clinic documents..."
docker compose exec -T api node scripts/seed-demo.mjs

echo
echo "Clinivolve is running:"
docker compose ps
echo
echo "Qdrant: http://localhost:6333"
echo "API:    http://localhost:3000"
