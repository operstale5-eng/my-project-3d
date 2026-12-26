#!/bin/bash
# v226_ghpages.sh — чистая gh-pages: только стенд каталогов
# (index/zvuki/postroyki + sounds). Рабочие файлы проекта не трогаем:
# используем git worktree в /tmp/wt_ghpages (v226_ghpages2.sh).
# Этот скрипт — обёртка-совместимость (вызывает v226_ghpages2.sh).
set -euo pipefail
cd /home/z/my-project
exec bash scripts/v226_ghpages2.sh "$@"
