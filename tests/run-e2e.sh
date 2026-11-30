#!/bin/sh
# Usage: tests/run-e2e.sh [query]   (needs google-chrome, python3). Prints results page text.
cd "$(dirname "$0")/.."
nohup python3 -m http.server 8765 >/tmp/http.log 2>&1 </dev/null &
PID=$!
sleep 1
timeout 100 google-chrome --headless=new --no-sandbox --disable-gpu --window-size=390,844 --virtual-time-budget=${BUDGET:-90000} --dump-dom "http://localhost:8765/tests/e2e.html$1" 2>/dev/null | sed -n '/<pre id="out"/,/<\/pre>/p'
kill $PID
