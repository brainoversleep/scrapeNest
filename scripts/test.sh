#!/usr/bin/env bash
# Runs the browser unit tests in headless Chrome. Needs only python3 + Chrome.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${PORT:-8799}"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
[[ -x "$CHROME" ]] || CHROME="$(command -v google-chrome || command -v chromium || true)"
[[ -n "$CHROME" ]] || { echo "Chrome not found. Set CHROME=/path/to/chrome" >&2; exit 1; }

python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
SERVER=$!; disown $SERVER
PROFILE="$(mktemp -d)"
trap 'kill $SERVER 2>/dev/null; rm -rf "$PROFILE"' EXIT
sleep 1

OUT="$("$CHROME" --headless=new --disable-gpu --user-data-dir="$PROFILE" --window-size=1200,900 \
  --virtual-time-budget=20000 --dump-dom "http://127.0.0.1:$PORT/test/unit/index.html" 2>/dev/null)"

echo "$OUT" | grep -oE '<li class="(pass|fail)">[^<]*' | sed -E 's/<li class="(pass|fail)">//'
TITLE="$(echo "$OUT" | grep -oE '<title>[^<]*' | sed 's/<title>//')"
echo "----"
echo "$TITLE"
[[ "$TITLE" == PASS* ]]
