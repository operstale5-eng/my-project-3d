#!/bin/bash
# gh_release_v248.sh — релиз v248 на GitHub (ZIP + notes)
set -euo pipefail
OWNER="operstale5-eng"; REPO="my-project-3d"; TAG="v248"
ZIP="/home/z/my-project/download/StalnoyRevers-win_x64_v248.zip"
API="https://api.github.com"
TOKEN="$(cat /home/z/my-project/.ghtokenc)"
NOTES_FILE="/home/z/my-project/download/v248_release_notes.md"
RESP=$(curl -s -X POST "$API/repos/$OWNER/$REPO/releases" \
  -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" -d @- <<JSON
{
  "tag_name": "$TAG",
  "target_commitish": "main",
  "name": "v248 «ЗИМА · ВЫБОР ИГРОКА: НОВЫЕ МОДЕЛИ»",
  "body": $(python3 -c "import json;print(json.dumps(open('$NOTES_FILE',encoding='utf-8').read()))"),
  "prerelease": false
}
JSON
)
REL_ID=$(echo "$RESP" | python3 -c "import json,sys;d=json.load(sys.stdin);print(d.get('id',''))")
[ -z "$REL_ID" ] && { echo "ОШИБКА:"; echo "$RESP" | head -5; exit 1; }
echo "release id=$REL_ID"
UPLOAD_URL="$API/uploads/repos/$OWNER/$REPO/releases/$REL_ID/assets?name=$(basename "$ZIP")"
UP=$(curl -s -X POST "$UPLOAD_URL" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/zip" --data-binary "@$ZIP")
BROWSER_URL=$(echo "$UP" | python3 -c "import json,sys;d=json.load(sys.stdin);print(d.get('browser_download_url',''))")
[ -z "$BROWSER_URL" ] && { echo "ОШИБКА asset:"; echo "$UP" | head -5; exit 1; }
echo "ASSET_URL=$BROWSER_URL"
