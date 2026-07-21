#!/bin/sh
set -e

echo "🚀 Starting ProofPoint Dashboard..."
echo "📦 Running Prisma migrations..."

if ! npx prisma migrate deploy; then
  echo "⚠️ Prisma migrate deploy failed. Checking for known recoverable migration failure..."

  if [ "${PRISMA_AUTO_REPAIR_KNOWN_MIGRATIONS:-false}" = "true" ]; then
    node /app/scripts/repair-known-prisma-migration.mjs
    echo "🔁 Retrying Prisma migrations after repair..."
    npx prisma migrate deploy
  else
    echo "Automatic migration repair is disabled. Set PRISMA_AUTO_REPAIR_KNOWN_MIGRATIONS=true to enable."
    exit 1
  fi
fi

echo "🔎 Verifying Prisma migration state..."
npx prisma migrate status
echo "✅ Prisma migrations complete and database schema is up to date."

if [ "${PRISMA_AUTO_SEED:-false}" = "true" ]; then
  echo "🌱 Running database seed..."
  npm run db:seed
  echo "✅ Database seed complete."
else
  echo "⏭️ Database seed skipped (default). Set PRISMA_AUTO_SEED=true only for an intentional data import/bootstrap run."
fi

echo "⏱️ Starting observation auto-acknowledgement worker..."
node /app/scripts/observation-auto-acknowledgement-worker.mjs &

echo "🌐 Starting Next.js server on port ${PORT:-3000}..."
exec node server.js
