#!/bin/bash
# v285_rebuild.sh — пересборка десктоп-зипа v285 «АНИМАЦИИ + ПОТОЛКИ»
# (третья партия FBX + Pro Rifle Pack, смерти по направлению, ролл,
# 3-фазы прыжка, потолки ENTERABLE, красный кирпич, лут HQ).
# Пайплайн как в v279_rebuild.sh (esbuild+tailwind = обход OOM Next).
set -uo pipefail
cd /home/z/my-project
LOG=build_v285_rebuild.log
: > "$LOG"
{
  echo "== 1/4 инструментарий"
  bash scripts/v235_tools.sh || { echo "FAIL tools"; exit 1; }
  echo "== 2/4 web"
  node scripts/v184_build_web.mjs || { echo "FAIL web"; exit 1; }
  echo "== 3/4 desktop"
  bash scripts/v184_build_desktop.sh || { echo "FAIL desktop"; exit 1; }
  echo "== 4/4 pack+dist"
  bash scripts/v184_pack.sh || { echo "FAIL pack"; exit 1; }
  VER=v285 bash scripts/v184_dist.sh || { echo "FAIL dist"; exit 1; }
  echo "ALL-OK"
} >> "$LOG" 2>&1
tail -5 "$LOG"
