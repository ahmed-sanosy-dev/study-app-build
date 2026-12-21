#!/usr/bin/env bash
# قياس البناء الإنتاجي: build ثم start ثم تسجيل دخول ثم curl على الشاشات الحرجة.
set -euo pipefail
PORT="${PORT:-3100}"
EMAIL="${CHECK_EMAIL:-ci@test.local}"
PASS="${CHECK_PASS:-testtest12}"
SRC="${CHECK_SOURCE:-}"
echo "== build =="
npx next build
echo "== start =="
npx next start -p "$PORT" > /tmp/start.log 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true' EXIT
for i in $(seq 1 90); do
  if curl -sf -o /dev/null "http://localhost:$PORT/login"; then echo "server up after ${i}s"; break; fi
  sleep 1
done
COOKIE=/tmp/ci-cookie.txt
rm -f "$COOKIE"
curl -s -c "$COOKIE" -o /dev/null "http://localhost:$PORT/login"
CODE=$(curl -s -b "$COOKIE" -c "$COOKIE" -o /dev/null -w '%{http_code}' -X POST --data-urlencode "email=$EMAIL" --data-urlencode "password=$PASS" "http://localhost:$PORT/api/auth/signin")
echo "signin -> $CODE"
probe() {
  local path="$1" label="$2"
  local out
  out=$(curl -s -b "$COOKIE" -o /dev/null -w '%{http_code} %{time_total}' --max-time 10 "http://localhost:$PORT$path" || echo "TIMEOUT 10.000")
  echo "$label $path -> $out"
}
echo "== timings =="
probe /library library
probe /plan plan
if [ -n "$SRC" ]; then probe "/sources/$SRC" lecture; else echo "lecture skipped (no CHECK_SOURCE)"; fi
