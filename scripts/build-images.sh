#!/usr/bin/env bash
# Renders brand artwork with headless Chrome (no Node, no ImageMagick needed).
#   icons/icon{16,32,48,128}.png         extension icons
#   docs/images/hero.png                 README banner / GitHub social preview (1280x640)
#   docs/images/store-marquee.png        Chrome Web Store marquee tile (1400x560)
#   docs/images/store-small-tile.png     Chrome Web Store small promo tile (440x280)
#   docs/images/logo-512.png             high-res logo
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"

CHROME="${CHROME:-}"
if [[ -z "$CHROME" ]]; then
  for c in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
           "/Applications/Chromium.app/Contents/MacOS/Chromium" \
           "$(command -v google-chrome || true)" "$(command -v chromium || true)" "$(command -v chromium-browser || true)"; do
    if [[ -n "$c" && -x "$c" ]]; then CHROME="$c"; break; fi
  done
fi
[[ -n "$CHROME" ]] || { echo "Chrome/Chromium not found. Set CHROME=/path/to/chrome" >&2; exit 1; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

shot() { # url width height out
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --user-data-dir="$TMP/profile" --default-background-color=00000000 \
    --window-size="$2,$3" --screenshot="$4" "$1" >/dev/null 2>&1
  echo "  ✓ $4"
}

resize() { # in size out
  if command -v sips >/dev/null; then sips -z "$2" "$2" "$1" --out "$3" >/dev/null
  elif command -v magick >/dev/null; then magick "$1" -resize "$2x$2" "$3"
  elif command -v convert >/dev/null; then convert "$1" -resize "$2x$2" "$3"
  else echo "Need sips (macOS) or ImageMagick to resize icons" >&2; exit 1; fi
  echo "  ✓ $3"
}

mkdir -p icons docs/images
echo "Rendering logo…"
shot "file://$ROOT/assets/brand/icon.html" 512 512 "docs/images/logo-512.png"
for s in 16 32 48 128; do resize docs/images/logo-512.png "$s" "icons/icon$s.png"; done

echo "Rendering banners…"
shot "file://$ROOT/assets/brand/hero.html?size=hero" 1280 640 "docs/images/hero.png"
shot "file://$ROOT/assets/brand/hero.html?size=marquee" 1400 560 "docs/images/store-marquee.png"
shot "file://$ROOT/assets/brand/hero.html?size=small" 440 280 "docs/images/store-small-tile.png"
echo "Done."
