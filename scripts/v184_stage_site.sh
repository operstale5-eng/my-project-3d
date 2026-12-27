#!/bin/bash
# ============================================================
# v184_stage_site.sh — стейдж ZCode Sites из desktop-web/бандла
# (обход OOM Next-сборки: esbuild-бандл v184 уже собран и проверен
# смоук-тестом — меню/матч/0×404). Состав: server.mjs (статика +
# /api/ai) + static/ (вся игра) + z-ai-web-dev-sdk (112КБ, без deps).
# Лимиты: пакет ≤200МБ, ≤20k файлов, файл ≤25МБ.
# ============================================================
set -euo pipefail
cd /home/z/my-project

STAGE=.zcode-site/stage
test -f desktop-web/index.html || { echo "desktop-web/ не собран — запусти scripts/v184_build_desktop.sh"; exit 1; }

rm -rf "$STAGE"
mkdir -p "$STAGE/static" "$STAGE/node_modules"

# сервер (статика + /api/ai)
cp scripts/server_v184.mjs "$STAGE/server.mjs"

# статик-бандл игры целиком
cp -r desktop-web/. "$STAGE/static/"

# z-ai-web-dev-sdk для /api/ai (dependencies: {} — копируется целиком)
cp -r node_modules/z-ai-web-dev-sdk "$STAGE/node_modules/z-ai-web-dev-sdk"
rm -rf "$STAGE/node_modules/z-ai-web-dev-sdk/node_modules"

# start.sh — шаблон скилла site-deploy (Node-сервер, foreground, 0.0.0.0:3000)
cat > "$STAGE/start.sh" <<'EOF'
#!/usr/bin/env bash
# ZCode Sites start.sh — Node-сервер стейджа (static-бандл игры + /api/ai).
# Работает на переднем плане на 0.0.0.0:3000.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
export NODE_ENV=production
export PORT="${PORT:-3000}"
export HOST=0.0.0.0
exec node server.mjs
EOF
chmod +x "$STAGE/start.sh"

# метрики против лимитов
echo "=== stage: $(du -sh $STAGE | cut -f1), files: $(find $STAGE -type f | wc -l) ==="
find "$STAGE" -size +25M -type f | sed 's/^/OVER25M: /' || true
du -sh "$STAGE/static" "$STAGE/node_modules" | sed 's/^/  /'
