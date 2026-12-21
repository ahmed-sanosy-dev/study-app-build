#!/usr/bin/env bash
# تهيئة قاعدة التطوير من الصفر: قاعدة PGlite على السوكيت، وبعدها الترحيلات والبذور
# عبر نفس السوكيت. الترتيب ده مقصود: أي كتابة بتحصل من برّه السوكيت (PGlite مباشر)
# مش مضمون إن التطبيق يشوفها، وده اللي كان بيخلّي البذور تفشل على مجلد بيانات فاضي.
set -eu
cd "$(dirname "$0")/.."

pkill -f 'next[-]server' 2>/dev/null || true
pkill -f 'scripts/dev-db.mjs' 2>/dev/null || true
sleep 1

DB_ENV='postgres://postgres@127.0.0.1:5433/postgres'
setsid bash -c 'exec node scripts/dev-db.mjs' > /tmp/devdb.log 2>&1 < /dev/null &
for i in $(seq 1 20); do
  if (echo > /dev/tcp/127.0.0.1/5433) 2>/dev/null; then break; fi
  sleep 1
done
if ! (echo > /dev/tcp/127.0.0.1/5433) 2>/dev/null; then
  echo db-down
  tail -3 /tmp/devdb.log
  exit 1
fi
echo db-up

export DATABASE_URL="$DB_ENV" PGSSLMODE=disable PG_POOL_MAX=1
node scripts/migrate.mjs | tail -2
node scripts/seed.mjs | tail -3
node scripts/seed-demo.mjs | tail -6
unset DATABASE_URL

setsid bash -c 'exec env DATABASE_URL='"$DB_ENV"' PGSSLMODE=disable PG_POOL_MAX=1 SESSION_SECRET=dev-secret-change-me npx next start -p 3100' > /tmp/prod.log 2>&1 < /dev/null &
for i in $(seq 1 25); do
  code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/login 2>/dev/null || true)
  if [ "$code" = "200" ]; then echo app-up; exit 0; fi
  sleep 1
done
echo app-down
tail -5 /tmp/prod.log
