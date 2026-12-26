#!/bin/bash
# ============================================================
# v235_tools.sh — восстановление инструментария десктоп-сборки
# после отката песочницы (исчезают /tmp/neu-cli, cache/, desktop-app/).
# CLI Neutralino ставится ВНУТРИ проекта (.tools/neu-cli, в .gitignore),
# рантайм v6.11.0 и клиентская библиотека — в cache/ (как в v184_build_desktop.sh).
# После этого: v184_build_desktop.sh -> v184_pack.sh -> v184_dist.sh
# ============================================================
set -euo pipefail
ROOT=/home/z/my-project
NEUDIR="$ROOT/.tools/neu-cli"
mkdir -p "$NEUDIR" "$ROOT/cache"

if [ ! -x "$NEUDIR/node_modules/.bin/neu" ]; then
  printf '{ "name": "neu-cli", "private": true }\n' > "$NEUDIR/package.json"
  npm install --prefix "$NEUDIR" @neutralinojs/neu@11.8.0 --no-audit --no-fund
fi
echo "neu CLI: $("$NEUDIR/node_modules/.bin/neu" --version 2>&1 | head -1)"

# клиентская библиотека (unpkg -> fallback на github-релиз)
LIB="$ROOT/cache/neutralino.js"
if [ ! -f "$LIB" ] || [ "$(stat -c%s "$LIB")" -lt 10000 ]; then
  curl -sL -m 60 -o "$LIB" "https://unpkg.com/@neutralinojs/lib@6.11.0/dist/neutralino.js" || true
  if [ "$(stat -c%s "$LIB" 2>/dev/null || echo 0)" -lt 10000 ]; then
    curl -sL -m 60 -o "$LIB" "https://github.com/neutralinojs/neutralino.js/releases/download/v6.11.0/neutralino.js"
  fi
fi
echo "neutralino.js: $(stat -c%s "$LIB") байт"
