#!/usr/bin/env bash
# Redraws the static link-preview cards from share-cards.html. Needs Chrome and
# a network connection (the page loads its fonts from Google Fonts).
#   CHROME=/path/to/chrome ./render.sh [output-dir]
# With an output dir, writes fantasy.png and home.png there instead of the app.
set -euo pipefail
cd "$(dirname "$0")"
native() { cygpath -m "$1" 2>/dev/null || echo "$1"; } # Windows Chrome needs drive paths
here=$(native "$PWD")
app="$here/../../../frontend/app"
chrome=${CHROME:-"/c/Program Files/Google/Chrome/Application/chrome.exe"}

shoot() {
  # A profile per card, kept between runs: two Chromes cannot share one, and a
  # warm one skips first-run setup and the font download.
  local profile="${TMPDIR:-/tmp}/flickstat-share-card-$1"
  mkdir -p "$profile"
  "$chrome" --headless=new --disable-gpu --hide-scrollbars --window-size=1200,630 \
    --force-device-scale-factor=1 --virtual-time-budget=4000 --no-first-run \
    --disable-extensions --disable-background-networking --disable-sync \
    --user-data-dir="$(native "$profile")" \
    --screenshot="$2" "file:///${here#/}/share-cards.html?card=$1" 2>/dev/null
}

if [ $# -gt 0 ]; then
  fantasy="$1/fantasy.png" home="$1/home.png"
else
  fantasy="$app/fantasy/opengraph-image.png" home="$app/opengraph-image.png"
fi
shoot fantasy "$fantasy" & a=$!
shoot home "$home" & b=$!
wait $a
wait $b
