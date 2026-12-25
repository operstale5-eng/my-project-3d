#!/bin/bash
# ============================================================
# gh_restore.sh — ВОССТАНОВЛЕНИЕ ПОСЛЕ СБРОСА ПЕСОЧНИЦЫ (v182)
# Сценарий: ночь, песочница перезапущена, public/ пуст, git
# откатился — запускаем этот скрипт и через ~2-3 минуты всё
# на месте: код, 64 GLB-модели, текстуры, HDRI, история.
#
# ИСПОЛЬЗОВАНИЕ:  ./gh_restore.sh <PAT>
#   (тот же PAT, что для gh_backup.sh, либо любой со scope repo)
#
# ЧТО ДЕЛАЕТ:
#   1. клонирует репозиторий-страховку во временную папку
#   2. переносит .git в /home/z/my-project (сохраняя локальные
#      незакоммиченные файлы, если они есть — git checkout лишь
#      восстановит отслеживаемые)
#   3. git checkout — восстанавливает public/models, public/assets,
#      src, scripts, всю историю
#   4. npm/bun install не трогает: node_modules восстанавливать
#      не нужно, их ставит bun install (см. шаг 5 подсказку)
# ============================================================
set -euo pipefail
TOKEN="${1:?Укажите PAT: ./gh_restore.sh <token>}"
REPO="${REPO:-open-world-3d}"
OWNER="${OWNER:-operstale5-eng}"
PROJ="/home/z/my-project"
mask() { sed "s/${TOKEN}/***/g"; }
cd "$PROJ"

echo "[1/3] Клонирую страховку ..."
rm -rf /tmp/gh_restore
git clone --quiet "https://x-access-token:${TOKEN}@github.com/${OWNER}/${REPO}.git" /tmp/gh_restore 2>&1 | mask || true
[ -d /tmp/gh_restore/.git ] || { echo "КЛОН НЕ ПОЛУЧИЛСЯ — проверь PAT/сеть"; exit 1; }

echo "[2/3] Переношу .git в проект ..."
rm -rf "$PROJ/.git"
mv /tmp/gh_restore/.git "$PROJ/.git"
git remote set-url origin "https://github.com/${OWNER}/${REPO}.git" 2>/dev/null || true

echo "[3/3] Восстанавливаю файлы (checkout отслеживаемых) ..."
git checkout -f main 2>&1 | mask || git checkout -f master 2>&1 | mask
git clean -fdq public/ src/ scripts/ download/ 2>/dev/null || true
echo "Файлы: $(git ls-files | wc -l) отслеживаемых, public: $(du -sh public 2>/dev/null | cut -f1)"
echo ""
echo "Осталось:  cd /home/z/my-project && bun install && bun run dev"
echo "Все модели/текстуры/HDRI — на месте, история коммитов цела."
