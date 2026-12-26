#!/bin/bash
# v254_occ_build.sh — сборка браузерной разведки заполнения моделей (esbuild → public/)
cd /home/z/my-project
printf '%s\n' '<!doctype html><meta charset="utf-8"><title>v254 occupancy probe</title><script type="module" src="/_v254_occ_probe.js"></script>' > public/_v254_occ_probe.html
npx esbuild scripts/v254_occ_entry.mjs --bundle --format=esm --platform=browser \
  --loader:.ts=ts --outfile=public/_v254_occ_probe.js --log-level=warning || exit 1
node scripts/v254_occ_browser.mjs
rm -f public/_v254_occ_probe.html public/_v254_occ_probe.js
