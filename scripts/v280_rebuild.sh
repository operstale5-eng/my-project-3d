#!/bin/bash
# v280_rebuild.sh — пересборка десктоп-зипа v280 «ПОД НОГАМИ ЗЕМЛЯ»
# (кнопки КООП/ОНЛАЙН + OnlineTab, экран загрузки, панель ПРЯМОЙ ЭФИР,
# версия в шапке). Пайплайн как в v255_rebuild_upload.sh.
set -uo pipefail
cd /home/z/my-project
LOG=build_v280_rebuild.log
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
  VER=v280 bash scripts/v184_dist.sh || { echo "FAIL dist"; exit 1; }
  echo "ALL-OK"
} >> "$LOG" 2>&1
tail -5 "$LOG"
