#!/usr/bin/env bash
# Serves the repo so you can try ScrapeNest on the demo pages:
#   http://localhost:8787/test/fixtures/
cd "$(dirname "$0")/.."
echo "Demo playground: http://localhost:${PORT:-8787}/test/fixtures/"
exec python3 -m http.server "${PORT:-8787}" --bind 127.0.0.1
