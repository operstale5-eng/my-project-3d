#!/bin/bash
# ============================================================
# gh_release_v184.sh <PAT> — Release v184 на GitHub my-project-3d
# с архивом десктоп-игры StalnoyRevers-win_x64.zip (105 МБ).
#
# ИСПОЛЬЗОВАНИЕ:  ./gh_release_v184.sh <fine-grained PAT>
#   PAT: Settings → Developer settings → Fine-grained tokens →
#   repo my-project-3d, Contents: Read and Write
#   (релевантные эндпоинты: releases/create + upload asset)
#
# Что делает:
#   1. создаёт release с тегом v184 (тег создаётся автоматически)
#   2. заливает zip как asset → браузерная ссылка на скачивание
# Токен нигде не сохраняется.
# ============================================================
set -euo pipefail
TOKEN="${1:?Укажи PAT: ./gh_release_v184.sh <token>}"
OWNER="${OWNER:-operstale5-eng}"
REPO="${REPO:-my-project-3d}"
TAG="${TAG:-v184}"
ZIP="${ZIP:-/home/z/my-project/download/StalnoyRevers-win_x64.zip}"
API="https://api.github.com"

mask() { sed "s/${TOKEN}/***/g"; }

test -f "$ZIP" || { echo "нет $ZIP"; exit 1; }

echo "[1/2] создаю release $TAG на $OWNER/$REPO ..."
code=$(curl -s -o /tmp/rel.json -w "%{http_code}" \
  -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" \
  -X POST "$API/repos/$OWNER/$REPO/releases" \
  -d "{\"tag_name\":\"$TAG\",\"name\":\"СТАЛЬНОЙ РЕВЕРС v184 — ДЕСКТОП (Windows)\",\"body\":\"Локальное Windows-приложение: без браузера, без интернета, без установки. Распакуй архив → запусти StalnoyRevers-win_x64.exe (Win 10/11). SmartScreen: «Подробнее» → «Выполнить в любом случае». Управление — в README внутри архива.\",\"draft\":false,\"prerelease\":false}")
if [ "$code" != "201" ]; then
  echo "HTTP $code:"; python3 -c "import json;d=json.load(open('/tmp/rel.json'));print(d.get('message'))" 2>/dev/null
  exit 1
fi
ID=$(python3 -c "import json;print(json.load(open('/tmp/rel.json'))['id'])")
echo "  release id: $ID"

echo "[2/2] заливаю asset ($(du -h "$ZIP" | cut -f1)) ..."
code=$(curl -s -o /tmp/asset.json -w "%{http_code}" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/zip" \
  --data-binary @"$ZIP" \
  "https://uploads.github.com/repos/$OWNER/$REPO/releases/$ID/assets?name=StalnoyRevers-win_x64.zip")
if [ "$code" != "201" ]; then
  echo "HTTP $code:"; python3 -c "import json;d=json.load(open('/tmp/asset.json'));print(d.get('message'))" 2>/dev/null
  exit 1
fi
URL=$(python3 -c "import json;print(json.load(open('/tmp/asset.json'))['browser_download_url'])")
echo "ГОТОВО: $URL"
echo "Страница релиза: https://github.com/$OWNER/$REPO/releases/tag/$TAG"
