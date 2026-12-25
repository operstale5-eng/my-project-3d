#!/bin/bash
# ============================================================
# gh_release_v247.sh — Release v247 на GitHub с архивом игры
# (по образцу gh_release_v246.sh; токен из .ghtokenc)
# ============================================================
set -euo pipefail
OWNER="${OWNER:-operstale5-eng}"
REPO="${REPO:-my-project-3d}"
TAG="${TAG:-v247}"
ZIP="${ZIP:-/home/z/my-project/download/StalnoyRevers-win_x64_v247.zip}"
API="https://api.github.com"
TOKEN="$(cat /home/z/my-project/.ghtokenc)"
NOTES_FILE="/home/z/my-project/download/v247_release_notes.md"

# 1. создать release (если тег есть — используется существующий)
RESP=$(curl -s -X POST "$API/repos/$OWNER/$REPO/releases" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Accept: application/vnd.github+json" \
  -d @- <<JSON
{
  "tag_name": "$TAG",
  "target_commitish": "main",
  "name": "v247 «ЗИМА · ЛУНА, МЛЕЧНЫЙ ПУТЬ И ЁЛКИ»",
  "body": $(python3 -c "import json;print(json.dumps(open('$NOTES_FILE',encoding='utf-8').read()))"),
  "prerelease": false
}
JSON
)
REL_ID=$(echo "$RESP" | python3 -c "import json,sys;d=json.load(sys.stdin);print(d.get('id',''))")
if [ -z "$REL_ID" ]; then
  echo "ОШИБКА создания release:"; echo "$RESP" | head -5
  exit 1
fi
echo "release id=$REL_ID"

# 2. залить zip как asset
UPLOAD_URL="https://uploads.github.com/repos/$OWNER/$REPO/releases/$REL_ID/assets?name=$(basename "$ZIP")"
UP=$(curl -s -X POST "$UPLOAD_URL" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/zip" \
  --data-binary "@$ZIP")
BROWSER_URL=$(echo "$UP" | python3 -c "import json,sys;d=json.load(sys.stdin);print(d.get('browser_download_url',''))")
if [ -z "$BROWSER_URL" ]; then
  echo "ОШИБКА загрузки asset:"; echo "$UP" | head -5
  exit 1
fi
echo "ASSET_URL=$BROWSER_URL"
echo "OK: $TAG опубликован"
