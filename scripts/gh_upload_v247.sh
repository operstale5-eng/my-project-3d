#!/bin/bash
# gh_upload_v247.sh — догрузка ZIP в уже созданный release v247
# (id известен; если ассет уже есть — сначала удалить)
set -euo pipefail
OWNER="operstale5-eng"
REPO="my-project-3d"
TAG="v247"
ZIP="/home/z/my-project/download/StalnoyRevers-win_x64_v247.zip"
API="https://api.github.com"
TOKEN="$(cat /home/z/my-project/.ghtokenc)"

REL_ID=$(curl -s -H "Authorization: Bearer $TOKEN" "$API/repos/$OWNER/$REPO/releases/tags/$TAG" | python3 -c "import json,sys;print(json.load(sys.stdin).get('id',''))")
[ -z "$REL_ID" ] && { echo "нет release $TAG"; exit 1; }
echo "release id=$REL_ID"

# удалить существующий ассет с тем же именем (если был)
AID=$(curl -s -H "Authorization: Bearer $TOKEN" "$API/repos/$OWNER/$REPO/releases/$REL_ID/assets" | python3 -c "
import json,sys
for a in json.load(sys.stdin):
    if a['name']=='$(basename "$ZIP")': print(a['id']); break")
if [ -n "$AID" ]; then
  curl -s -X DELETE -H "Authorization: Bearer $TOKEN" "$API/repos/$OWNER/$REPO/releases/assets/$AID"
  echo "старый ассет $AID удалён"
fi

UPLOAD_URL="$API/uploads/repos/$OWNER/$REPO/releases/$REL_ID/assets?name=$(basename "$ZIP")"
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
echo "OK: $TAG ассет загружен ($(stat -c%s "$ZIP") байт)"
