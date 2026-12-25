#!/bin/bash
set -euo pipefail
OWNER="operstale5-eng"; REPO="my-project-3d"; TAG="v249.1"
ZIP="/home/z/my-project/download/StalnoyRevers-win_x64_v249.1.zip"
API="https://api.github.com"
TOKEN="$(cat /home/z/my-project/.ghtokenc)"
BODY=$(python3 -c "import json;print(json.dumps('''v249.1 «ЛАМПЫ + КАПСУЛА» — фиксы по вашему репорту.

1. ГИРЛЯНДА СЛИШКОМ БОЛЬШАЯ — исправлено: дуга Fairy Lights растягивалась на высоту ёлки (лампы «с голову человека»). Теперь реальный масштаб уличной гирлянды: дуга 4.3 м, лампы 5-7 см, висит над кроной ёлки (0.55 её высоты).

2. ПРОХОДИЛ СКВОЗЬ ДАЧУ — исправлено: все здания из v249 получили коллизию (коробочный коллайдер по фактическому bbox, как процедурные дома): дача, сруб, маяк, водобашня, радиовышка, караулка, кран, экскаватор, ангар, контейнеры, забор, качалка, снегоход, дрезина, палатка, бочки, пляж-набор. Регистрируются в живую сетку физики (addCollidersToGrid) — сквозь них больше не пройти.

Список всех 30 скачанных моделей Sketchfab — в следующем сообщении для сверки.'''))")
RESP=$(curl -s -X POST "$API/repos/$OWNER/$REPO/releases" \
  -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" \
  -d "{\"tag_name\":\"$TAG\",\"target_commitish\":\"main\",\"name\":\"v249.1 «ЛАМПЫ + КАПСУЛА: фиксы репорта»\",\"body\":$BODY,\"prerelease\":false}")
REL_ID=$(echo "$RESP" | python3 -c "import json,sys;d=json.load(sys.stdin);print(d.get('id',''))")
[ -z "$REL_ID" ] && { echo "ОШИБКА release:"; echo "$RESP" | head -4; exit 1; }
echo "release id=$REL_ID"
curl -s -X POST "https://uploads.github.com/repos/$OWNER/$REPO/releases/$REL_ID/assets?name=$(basename "$ZIP")" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/zip" \
  --data-binary "@$ZIP" -o /tmp/up2491.json
python3 -c "import json;d=json.load(open('/tmp/up2491.json'));print('state:',d.get('state'),'| size:',round(d.get('size',0)/1048576,1),'МБ');print('url:',d.get('browser_download_url'))"
