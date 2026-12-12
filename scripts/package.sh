#!/usr/bin/env bash
# Builds dist/scrapenest-<version>.zip ready for the Chrome Web Store.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION="$(python3 -c 'import json;print(json.load(open("manifest.json"))["version"])')"
mkdir -p dist
OUT="dist/scrapenest-$VERSION.zip"
rm -f "$OUT"
zip -qr "$OUT" manifest.json icons src -x '*.DS_Store'
echo "Created $OUT ($(du -h "$OUT" | cut -f1))"
