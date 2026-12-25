#!/bin/bash
# v260_dist_local.sh — сборка дистрибутива v260 (web + desktop + зип) без GH-выгрузки
set -uo pipefail
cd /home/z/my-project
LOG=build_v260.log
: > "$LOG"
{
  echo "== 1/4 инструменты"
  bash scripts/v235_tools.sh || { echo "FAIL tools"; exit 1; }
  echo "== 2/4 web"
  node scripts/v184_build_web.mjs || { echo "FAIL web"; exit 1; }
  echo "== 3/4 desktop"
  bash scripts/v184_build_desktop.sh || { echo "FAIL desktop"; exit 1; }
  echo "== 4/4 pack+dist"
  bash scripts/v184_pack.sh || { echo "FAIL pack"; exit 1; }
  VER=v260 bash scripts/v184_dist.sh || { echo "FAIL dist"; exit 1; }
  echo "ГОТОВО-ЛОКАЛЬНО"
} >> "$LOG" 2>&1
tail -2 "$LOG"
