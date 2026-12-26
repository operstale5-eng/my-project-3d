#!/bin/bash
# v254_view_build.sh — сборка + отрисовка пропа с 4 сторон.
# Запуск: bash scripts/v254_view_build.sh <key> [height]   (нужен http.server 8098 -d public)
cd /home/z/my-project
KEY="$1"; HGT="${2:-0}"
printf '%s\n' "<!doctype html><meta charset=\"utf-8\"><title>v254 view probe</title><script>window.__view={key:'$KEY',height:$HGT}</script><script type=\"module\" src=\"/_v254_view_probe.js\"></script>" > public/_v254_view_probe.html
npx esbuild scripts/v254_view_entry.mjs --bundle --format=esm --platform=browser \
  --loader:.ts=ts --outfile=public/_v254_view_probe.js --log-level=warning || exit 1
node scripts/v254_view_browser.mjs "$KEY"
rm -f public/_v254_view_probe.html public/_v254_view_probe.js
