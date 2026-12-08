#!/bin/bash
# v183_stage.sh — сборка стейджа ZCode Sites из свежего standalone.
# Лимиты: пакет ≤200МБ, ≤20k файлов, файл ≤25МБ. Из public/models
# берём ВСЁ (сжатые GLB + draco-wasm), из assets/v180 — только
# подключённые в код файлы (сейчас один: hdri/sky_day_2k.hdr),
# остальные 159МБ текстур пока не подключены (см. v183_статус).
set -euo pipefail
cd /home/z/my-project
SRC=.next/standalone
STAGE=.zcode-site/stage

rm -rf "$STAGE"
mkdir -p "$STAGE/public"

# сервер + ноды
cp -r "$SRC/server.js" "$STAGE/"
cp -r "$SRC/node_modules" "$STAGE/"
cp "$SRC/package.json" "$STAGE/"
mkdir -p "$STAGE/.next"
# standalone/.next уже содержит ТОЧНО нужный набор (BUILD_ID,
# манифесты, server, static) — копируем целиком
cp -r "$SRC/.next/." "$STAGE/.next/"

# public: модели/декодеры/статика — всё, кроме тяжёлых assets
cp -r public/models "$STAGE/public/models"
cp -r public/fonts "$STAGE/public/fonts" 2>/dev/null || true
for f in robots.txt logo.svg favicon.ico; do
  [ -f "public/$f" ] && cp "public/$f" "$STAGE/public/$f"
done
# подключённые ассеты (остальное не входит в бандл — см. grep 'assets/v180')
mkdir -p "$STAGE/public/assets/v180/hdri"
cp public/assets/v180/hdri/sky_day_2k.hdr "$STAGE/public/assets/v180/hdri/"
# v187 «ФОТО»: PBR-текстуры PolyHaven (кирпич/доски/металл/асфальт/
# бетон/земля/крыша) — грузятся через loadPhotoTexture() в world.ts
mkdir -p "$STAGE/public/assets/v187/textures"
cp public/assets/v187/textures/*.webp "$STAGE/public/assets/v187/textures/"
# v190 «ФОТО 2.0»: 16 новых CC0-текстур PolyHaven (гравий/доски-полы/
# плитка/булыжник/сухая трава...) — маппинг v187→v190 в textures.ts
# (V190_MAP) + новые применения (щебень-обочины, настил вышки)
mkdir -p "$STAGE/public/assets/v190/textures"
cp public/assets/v190/textures/*.webp "$STAGE/public/assets/v190/textures/"

# z-ai-config для SDK (/api/ai — ГОЛОСА ШТАБА): конфиг живёт в /etc
# песочницы; на ZCode Sites его нет — кладём рядом с server.js
if [ -f /etc/.z-ai-config ]; then
  cp /etc/.z-ai-config "$STAGE/.z-ai-config"
  chmod 444 "$STAGE/.z-ai-config"
fi

# start.sh (шаблон скилла, уже настроен на standalone server.js)
cat > "$STAGE/start.sh" <<'EOF'
#!/usr/bin/env bash
# ZCode Sites start.sh for a Node.js server. Runs in the foreground on 0.0.0.0:3000.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
export NODE_ENV=production
export PORT="${PORT:-3000}"
export HOST=0.0.0.0 HOSTNAME=0.0.0.0
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=768}"
export DATA_DIR="${DATA_DIR:-$PWD/data}"
mkdir -p "$DATA_DIR"
exec node server.js
EOF
chmod +x "$STAGE/start.sh"

# метрики против лимитов
echo "=== stage: $(du -sh $STAGE | cut -f1), files: $(find $STAGE -type f | wc -l) ==="
find "$STAGE" -size +25M -type f | sed 's/^/OVER25M: /' || true
du -sh "$STAGE/public/models" "$STAGE/node_modules" "$STAGE/.next" | sed 's/^/  /'
