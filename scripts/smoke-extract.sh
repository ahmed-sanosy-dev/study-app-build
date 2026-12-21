#!/usr/bin/env bash
# سموك على البناء الإنتاجي: بيعيد استخراج محاضرة موجودة في التخزين.
# ده بالظبط المسار اللي كان بيفشل على Vercel (pdfjs worker).
set -u
cd "$(dirname "$0")/.."
APP=${APP:-http://127.0.0.1:3100}
SRC=$(jq -r .extractedId /tmp/gate-state.json)
echo "source=$SRC"

COOKIE=$(curl -s -i -X POST "$APP/api/auth/signin" \
  -H 'content-type: application/x-www-form-urlencoded' \
  --data-urlencode 'email=ahmed@example.com' \
  --data-urlencode 'password=study-app-2026' \
  | grep -i '^set-cookie' | sed 's/^[Ss]et-[Cc]ookie: //' | cut -d';' -f1)
echo "cookie_len=${#COOKIE}"

START=$(date +%s%N)
RES=$(curl -s -X POST "$APP/api/sources/$SRC/extract" -H "cookie: $COOKIE")
END=$(date +%s%N)
echo "extract: $(printf '%s' "$RES" | head -c 240)"
echo "extract_ms=$(( (END - START) / 1000000 ))"
