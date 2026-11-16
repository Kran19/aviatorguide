#!/bin/bash
set -e

echo "🚀 Starting deployment for aviatorguide / isportsguide..."

# 1. Pull latest code from GitHub
echo "📥 Pulling latest git changes..."
git pull origin main

# 2. Rebuild and restart docker containers (uses layer cache by default to avoid 2GB+ BuildKit cache bloat; set NO_CACHE=1 to force full rebuild)
echo "🐳 Rebuilding and starting Docker containers..."
if [ "${NO_CACHE:-0}" = "1" ]; then
  docker compose build --no-cache app
else
  docker compose build app
fi
docker compose up -d

# 3. Wait briefly for services to be ready
echo "⏳ Waiting for app container to initialize..."
sleep 5

# 4. Sync Prisma database schema (Prisma 7 compatible)
echo "🗄 Running Prisma database sync..."
docker compose exec -u root app prisma db push || true

echo "✅ Deployment completed successfully!"
docker compose ps
