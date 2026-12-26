#!/bin/bash
# v254_veh_build.sh — сборка браузерного зонда колёс (esbuild → public/)
cd /home/z/my-project
npx esbuild scripts/v254_veh_entry.mjs --bundle --format=esm --platform=browser \
  --loader:.ts=ts --outfile=public/_v254_veh_probe.js --log-level=warning || exit 1
node scripts/v254_veh_browser.mjs
