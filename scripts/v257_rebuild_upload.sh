#!/bin/bash
# v257_rebuild_upload.sh — восстановление зипа v257 после отката песочницы
# (пропали desktop-web/desktop-app/cache/.tools) и выгрузка в релиз GitHub.
# Лог: /home/z/my-project/build_v257_rebuild.log
set -uo pipefail
cd /home/z/my-project
LOG=build_v257_rebuild.log
: > "$LOG"
{
  echo "== 1/5 инструментарий"
  bash scripts/v235_tools.sh || { echo "FAIL tools"; exit 1; }
  echo "== 2/5 web"
  node scripts/v184_build_web.mjs || { echo "FAIL web"; exit 1; }
  echo "== 3/5 desktop"
  bash scripts/v184_build_desktop.sh || { echo "FAIL desktop"; exit 1; }
  echo "== 4/5 pack"
  bash scripts/v184_pack.sh || { echo "FAIL pack"; exit 1; }
  echo "== 5/5 dist"
  VER=v257 bash scripts/v184_dist.sh || { echo "FAIL dist"; exit 1; }
  echo "== выгрузка"
  python3 -I scripts/gh_release_v257.py || { echo "FAIL upload"; exit 1; }
  echo "ALL-OK"
} >> "$LOG" 2>&1
