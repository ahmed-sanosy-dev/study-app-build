#!/usr/bin/env bash
# إعادة بناء قاعدة التطوير: بينقل مجلد PGlite القديم لو اتقفل غلط، وبيشغل واحد جديد
set -u
cd "$(dirname "$0")/.."
pkill -f 'next[-]server' 2>/dev/null
pkill -f 'scripts/dev-db.mjs' 2>/dev/null
sleep 1
if [ -d data/pg ]; then mv data/pg "data/pg-broken-$(date +%s)"; fi
mkdir -p data/pg
setsid bash -c 'exec node scripts/dev-db.mjs' > /tmp/devdb4.log 2>&1 < /dev/null &
for i in $(seq 1 20); do
  if (echo > /dev/tcp/127.0.0.1/5433) 2>/dev/null; then echo db-up; exit 0; fi
  sleep 1
done
echo db-down
tail -3 /tmp/devdb4.log
