#!/bin/bash
# ============================================================
# v184_pack.sh — упаковка desktop-app в Neutralino-дистрибутив
# через официальный CLI (neu build): resources.neu + бинарники.
# CLI изолирован в /tmp/neu-cli (не в package.json проекта).
# Выход: desktop-app/dist/StalnoyRevers/
# ============================================================
set -euo pipefail
cd /home/z/my-project

# v235: CLI ищем внутри проекта (.tools/neu-cli — ставит scripts/v235_tools.sh,
# переживает перезапуск /tmp), затем по-старому в /tmp/neu-cli
NEU=/home/z/my-project/.tools/neu-cli/node_modules/.bin/neu
[ -x "$NEU" ] || NEU=/tmp/neu-cli/node_modules/.bin/neu
test -x "$NEU" || { echo "нет neu CLI — запусти scripts/v235_tools.sh"; exit 1; }

# cli-секцию neu добавляет сам, но пропишем явно для стабильности
python3 - <<'PY'
import json
p = 'desktop-app/neutralino.config.json'
d = json.load(open(p))
d['cli'] = {
    "binaryName": "StalnoyRevers",
    "resourcesPath": "resources/",
    "extensionsPath": "extensions/",
    "clientLibrary": "/neutralino.js",
    "binaryVersion": "6.11.0",
    "clientVersion": "6.11.0",
    "bins": ["win_x64", "linux_x64"],
}
# режим для сборки задаётся аргументом; в dist-конфиге — window
d['defaultMode'] = 'window'
json.dump(d, open(p, 'w'), indent=2)
print('[cfg] cli-секция добавлена')
PY

cd desktop-app
# v213-ФИКС УПАКОВКИ: neu build падал на .tmp/файлах (500/ENOENT).
# .tmp — рабочая копия neu CLI (конфиг/бинники), обновляется при
# neu update. ЛЕЧЕНИЕ: перед build СИНХРОНИЗИРУЕМ конфиг в .tmp
# (если .tmp нет — neu создаст сам) и НЕ удаляем его целиком.
if [ -d .tmp ]; then cp -f neutralino.config.json .tmp/neutralino.config.json; fi
echo "=== neu build (упаковка resources.neu) ==="
"$NEU" build --release 2>&1 | tail -15

echo "=== результат ==="
ls -la dist/StalnoyRevers/ 2>/dev/null || ls -la dist/ 2>/dev/null
du -sh dist/StalnoyRevers/resources.neu 2>/dev/null
find dist -type f -name '*.exe' -o -type f -name '*linux*' -o -name 'resources.neu' 2>/dev/null | head
