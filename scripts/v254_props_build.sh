#!/bin/bash
# v254_props_build.sh — сборка браузерного зонда пропов (esbuild → public/)
cd /home/z/my-project
printf '%s\n' '<!doctype html><meta charset="utf-8"><title>v254 props probe</title><script type="module" src="/_v254_props_probe.js"></script>' > public/_v254_props_probe.html
npx esbuild scripts/v254_props_entry.mjs --bundle --format=esm --platform=browser \
  --loader:.ts=ts --outfile=public/_v254_props_probe.js --log-level=warning || exit 1
node scripts/v254_props_browser.mjs
rm -f public/_v254_props_probe.html public/_v254_props_probe.js
