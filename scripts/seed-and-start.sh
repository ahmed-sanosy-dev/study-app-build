#!/usr/bin/env bash
# بذور العرض على السوكيت، بعدها السيرفر. بيتنادى لما تكون القاعدة جاهزة والترحيلات اتطبقت.
set -eu
cd "$(dirname "$0")/.."
pkill -f 'next[-]server' 2>/dev/null || true
sleep 1
env DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres PGSSLMODE=disable PG_POOL_MAX=1 \
  node scripts/seed.mjs | tail -4
env DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres PGSSLMODE=disable PG_POOL_MAX=1 \
  node scripts/seed-demo.mjs | tail -8
env DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres PGSSLMODE=disable PG_POOL_MAX=1 SESSION_SECRET=dev-secret-change-me \
  setsid bash -c 'exec npx next start -p 3100' > /tmp/prod.log 2>&1 < /dev/null &
for i in $(seq 1 25); do
  code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/login 2>/dev/null || true)
  if [ "$code" = "200" ]; then echo app-up; exit 0; fi
  sleep 1
done
echo app-down
tail -5 /tmp/prod.log
