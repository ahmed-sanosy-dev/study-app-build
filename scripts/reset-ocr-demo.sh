#!/usr/bin/env bash
# بترجّع المحاضرة الممسوحة لحالة «محتاجة قراءة» عشان البوابة تصورها، وبعدها بتشغل السيرفر.
set -eu
cd "$(dirname "$0")/.."
pkill -f 'next[-]server' 2>/dev/null || true
sleep 1
ID=$(jq -r .ocrId /tmp/gate-state.json)
env DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres PGSSLMODE=disable PG_POOL_MAX=1 node --input-type=module -e "
import { query } from './lib/db.mjs';
const id = process.argv[1];
await query('delete from pages where source_id = \$1', [id]);
await query(\"update sources set ocr_cursor = 0, status = 'ocr_needed', page_count = 5 where id = \$1\", [id]);
const r = await query('select status, page_count, ocr_cursor from sources where id = \$1', [id]);
console.log('reset', JSON.stringify(r[0]));
process.exit(0);
" "$ID"
env DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres PGSSLMODE=disable PG_POOL_MAX=1 SESSION_SECRET=dev-secret-change-me \
  setsid bash -c 'exec npx next start -p 3100' > /tmp/prod.log 2>&1 < /dev/null &
for i in $(seq 1 25); do
  code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/login 2>/dev/null || true)
  if [ "$code" = "200" ]; then echo app-up; exit 0; fi
  sleep 1
done
echo app-down
