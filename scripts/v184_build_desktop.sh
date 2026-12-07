#!/bin/bash
# ============================================================
# v184_build_desktop.sh — десктоп-сборка «СТАЛЬНОЙ РЕВЕРС»
# Цель: локальное Windows-приложение без браузера (Neutralino).
# Обход OOM: НЕ Next — esbuild (JS) + @tailwindcss/node (CSS).
# Этапы:
#   1. node scripts/v184_build_web.mjs   — бандл в desktop-web/
#   2. подготовка desktop-app/: ресурсы + нейтралко-конфиг
#   3. загрузка рантайма Neutralino (win_x64) один раз в cache/
# Этапы 4-5 (упаковка resources.neu + проверка) — в v184_pack.sh
# ============================================================
set -euo pipefail
cd /home/z/my-project

echo "=== [1/3] бандл web (esbuild + tailwind-node) ==="
node scripts/v184_build_web.mjs
python3 scripts/v184_icon.py

echo "=== [2/3] подготовка desktop-app/ ==="
APP=desktop-app
rm -rf "$APP"
mkdir -p "$APP/resources"

# клиентская библиотека neutralino.js (нужна neu build; кеш в cache/)
# v184.1 fix: cache/ ДОЛЖЕН существовать до curl (первый прогон умирал из-за set -e)
mkdir -p cache
if [ ! -f cache/neutralino.js ] || [ $(stat -c%s cache/neutralino.js 2>/dev/null || echo 0) -lt 10000 ]; then
  curl -sL -m 60 -o cache/neutralino.js "https://unpkg.com/@neutralinojs/lib@6.11.0/dist/neutralino.js"
fi
cp cache/neutralino.js "$APP/neutralino.js"

# --- веб-бандл игры ---
cp -r desktop-web/. "$APP/resources/"

# --- иконка (png 128x128 из canvas-рендера скриптом v184_icon) ---
if [ -f desktop-web/icon.png ]; then
  cp desktop-web/icon.png "$APP/resources/icon.png"
fi

# --- Neutralino-конфиг: window-режим, локальные ресурсы, порт 0 (случайный) ---
# cli-секция обязательна для neu build (v184_pack.sh / v184_dist.sh)
cat > "$APP/neutralino.config.json" <<'EOF'
{
  "applicationId": "ru.stalnoy.revers",
  "version": "1.0.0",
  "defaultMode": "window",
  "port": 0,
  "documentRoot": "/resources/",
  "url": "/",
  "enableServer": true,
  "tokenSecurity": "one-time",
  "enableNativeHTTP": true,
  "exportAuthInfo": false,
  "logging": {
    "enabled": false,
    "writeToLogFile": false
  },
  "modes": {
    "window": {
      "title": "СТАЛЬНОЙ РЕВЕРС — ОСТРОВ ГРОЗЫ",
      "size": { "width": 1280, "height": 720 },
      "minimumSize": { "width": 960, "height": 540 },
      "icon": "/resources/icon.png",
      "exitProcessOnClose": true,
      "center": true
    }
  },
  "cli": {
    "binaryName": "StalnoyRevers",
    "resourcesPath": "resources/",
    "extensionsPath": "extensions/",
    "clientLibrary": "/neutralino.js",
    "binaryVersion": "6.11.0",
    "clientVersion": "6.11.0",
    "bins": ["win_x64"]
  }
}
EOF
echo "[cfg] neutralino.config.json записан (modes.window + cli)"

echo "=== [3/3] Neutralino runtime v6.11.0 (кэш в cache/) ==="
mkdir -p cache
if [ ! -f cache/nl-v6.11.0.zip ] || [ $(stat -c%s cache/nl-v6.11.0.zip 2>/dev/null || echo 0) -lt 8000000 ]; then
  echo "[rt] качаю https://github.com/neutralinojs/neutralinojs/releases/download/v6.11.0/neutralinojs-v6.11.0.zip"
  curl -sL -m 300 -o cache/nl-v6.11.0.zip "https://github.com/neutralinojs/neutralinojs/releases/download/v6.11.0/neutralinojs-v6.11.0.zip"
fi
# распаковываем win_x64 (для юзера) и linux_x64 (для локальной проверки)
cd cache && unzip -oq nl-v6.11.0.zip neutralino-win_x64.exe neutralino-linux_x64 && cd ..
cp cache/neutralino-win_x64.exe "$APP/StalnoyRevers-win_x64.exe"
cp cache/neutralino-linux_x64 "$APP/neutralino-linux_x64-test"
chmod +x "$APP/StalnoyRevers-win_x64.exe" "$APP/neutralino-linux_x64-test" 2>/dev/null || true
ls -la "$APP/"

echo "=== ГОТОВО: desktop-app/ подготовлен ==="
du -sh desktop-app/resources
echo "exe: $(stat -c%s desktop-app/StalnoyRevers-win_x64.exe) байт"
find desktop-app/resources -type f | wc -l
