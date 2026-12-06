#!/bin/bash
# ============================================================
# gh_backup.sh — СТРАХОВКА ОТ СБРОСОВ ПЕСОЧНИЦЫ (v182)
# Полный бэкап проекта в GitHub: исходники + модели + текстуры
# + HDRI + вся git-история (pack ~322 МБ) одним git push.
#
# ИСПОЛЬЗОВАНИЕ:  ./gh_backup.sh <PAT>
#   PAT — classic personal access token, scope: repo
#   https://github.com/settings/tokens → Generate new token (classic)
#
# ЧТО ДЕЛАЕТ:
#   1. создаёт ПРИВАТНЫЙ репозиторий open-world-3d (409/422=уже есть — ок)
#   2. подключает remote и пушит ВСЮ историю одним push
#   3. вычищает токен из .git/config (безопасность)
# ВАЖНО: репозиторий держать private — в истории есть служебные
# токены скачивания (Sketchfab) в старых коммитах.
# ============================================================
set -euo pipefail
TOKEN="${1:?Укажите PAT: ./gh_backup.sh <token>}"
REPO="${REPO:-open-world-3d}"
OWNER="${OWNER:-operstale5-eng}"
cd /home/z/my-project

API="https://api.github.com"
mask() { sed "s/${TOKEN}/***/g" | sed "s/x-access-token:\*\*\*\/***/x-access-token:***/g"; }

echo "[1/3] Создаю приватный репозиторий $OWNER/$REPO ..."
code=$(curl -s -o /tmp/gh_repo.json -w "%{http_code}" -X POST "$API/user/repos" \
  -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" \
  -d "{\"name\":\"$REPO\",\"private\":true,\"description\":\"3D open-world game — full backup: source + models + textures + HDRI (~322MB)\"}")
if [ "$code" = "201" ]; then echo "  создан: https://github.com/$OWNER/$REPO"
elif [ "$code" = "202" ] || [ "$code" = "422" ]; then echo "  уже существует — пушу в него"
else echo "  HTTP $code:"; mask < /tmp/gh_repo.json | head -c 400; echo; exit 1; fi

echo "[2/3] Подключаю remote и пушу всю историю ..."
PUSH_URL="https://x-access-token:${TOKEN}@github.com/${OWNER}/${REPO}.git"
git remote remove origin 2>/dev/null || true
git remote add origin "$PUSH_URL"
pack=$(git count-objects -vH | awk '/size-pack/{print $2}')
echo "  размер истории: $pack"
if ! git push -u origin HEAD:main 2>&1 | mask; then
  echo "  push не прошёл — пробую с force (репозиторий-страховка, локальная история главнее):"
  git push -u origin HEAD:main --force 2>&1 | mask || { echo "PUSH FAIL"; exit 1; }
fi

# токен не остаётся в .git/config
git remote set-url origin "https://github.com/${OWNER}/${REPO}.git"
echo "[3/3] Готово: https://github.com/$OWNER/$REPO (private)"
echo "Проверка: git ls-remote origin HEAD"
git ls-remote origin HEAD | mask
