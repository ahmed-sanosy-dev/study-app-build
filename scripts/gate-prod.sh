#!/usr/bin/env bash
# بوابة البناء الحقيقي: بترجّع المحاضرة الممسوحة لحالتها الأولى، وبتجرّب سقف الوقت
# قبل ما السيرفر يقوم، وبعدين بتشغّل next start وبتضرب مسار الـOCR والشاشة فعلًا.
# السبب: أي ملف ناقص في حزمة الدالة بيبان على فيرسل بس، فالبوابة لازم تعدي من نفس الطريق.
set -eu
cd "$(dirname "$0")/.."

DB_ENV='postgres://postgres@127.0.0.1:5433/postgres'
ID=$(jq -r .ocrId /tmp/gate-state.json)

stop_server() {
  pkill -f 'next[-]server' 2>/dev/null || true
  sleep 1
}

start_server() {
  env DATABASE_URL="$DB_ENV" PGSSLMODE=disable PG_POOL_MAX=1 SESSION_SECRET=dev-secret-change-me \
    setsid bash -c 'exec npx next start -p 3100' > /tmp/prod.log 2>&1 < /dev/null &
  for i in $(seq 1 30); do
    code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/login 2>/dev/null || true)
    if [ "$code" = "200" ]; then echo app-up; return 0; fi
    sleep 1
  done
  echo app-down
  tail -5 /tmp/prod.log
  return 1
}

reset_ocr() {
  env DATABASE_URL="$DB_ENV" PGSSLMODE=disable PG_POOL_MAX=1 node --input-type=module -e "
import { query } from './lib/db.mjs';
const id = process.argv[1];
await query('delete from pages where source_id = \$1', [id]);
await query(\"update sources set ocr_cursor = 0, status = 'ocr_needed', page_count = 5 where id = \$1\", [id]);
const r = await query('select status, page_count, ocr_cursor from sources where id = \$1', [id]);
console.log('reset', JSON.stringify(r[0]));
process.exit(0);
" "$ID"
}

stop_server

# 0) القاعدة والبذور لازم يكونوا موجودين، وإلا البوابة مش هتقيس حاجة
if [ ! -f /tmp/gate-state.json ]; then
  echo 'gate-prod: مفيش /tmp/gate-state.json — شغّل scripts/bootstrap-local.sh الأول'
  exit 1
fi
if ! (echo > /dev/tcp/127.0.0.1/5433) 2>/dev/null; then
  setsid bash -c 'exec node scripts/dev-db.mjs' > /tmp/devdb.log 2>&1 < /dev/null &
  for i in $(seq 1 20); do (echo > /dev/tcp/127.0.0.1/5433) 2>/dev/null && break; sleep 1; done
  if ! (echo > /dev/tcp/127.0.0.1/5433) 2>/dev/null; then
    echo 'gate-prod: قاعدة التطوير مش قامت — شوف /tmp/devdb.log'
    exit 1
  fi
fi

# 1) سقف الوقت وstatement_timeout، من غير سيرفر شغال
reset_ocr
env DATABASE_URL="$DB_ENV" PGSSLMODE=disable PG_POOL_MAX=1 node scripts/ocr-deadline-check.mjs "$ID"

# 2) مسار الـOCR على بناء الإنتاج
reset_ocr
start_server
node scripts/prod-ocr-route.mjs

# 3) نفس الشاشة اللي أحمد بيضغطها، على محاضرة لسه ما اتقرتش
stop_server
reset_ocr
start_server
node scripts/ocr-flow.mjs

# 4) الـPWA على نفس السيرفر: مانيفست وأيقونات وقشرة بتفتح من غير نت
node scripts/pwa-offline-check.mjs

# 5) الوضع المحلي (المرحلة 5): مادة محلية، قراءة في المتصفح، صور عبر السيرفر
#    من غير تخزين، تصدير واستيراد، وتبديل وضع بيرفع مرة واحدة.
#    الفحص بيسأل التطبيق نفسه عن أرقام السيرفر، مش بيفتح اتصال تاني بالقاعدة
#    (قاعدة التطوير بتسمح باتصال واحد، والاتصال التاني بيقطع التطبيق).
env DATABASE_URL="$DB_ENV" PGSSLMODE=disable PG_CLIENT_MAX=0 node scripts/check-local.mjs

echo 'gate-prod: ok — مسار الـOCR والشاشة والقشرة اللي من غير نت والوضع المحلي شغالين على بناء الإنتاج'
