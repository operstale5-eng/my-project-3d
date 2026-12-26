#!/bin/bash
# ============================================================
# v236_fonts.sh — шрифты Geist для десктоп-сборки (v184_build_web.mjs).
# cache/geist стирается при откате песочницы, поэтому файлы лежат
# в scripts/fonts/geist (в git). Скрипт докачивает недостающие с CDN
# (пакет geist@1, лицензия SIL OFL) — идемпотентен.
# Запуск: scripts/v236_fonts.sh
# ============================================================
set -euo pipefail
DIR=/home/z/my-project/scripts/fonts/geist
mkdir -p "$DIR"
BASE="https://cdn.jsdelivr.net/npm/geist@1/dist/fonts"
dl() { # <имя-файла> <путь-в-пакете>
  if [ -s "$DIR/$1" ]; then echo "есть   $1"; return; fi
  curl -sL -m 90 -o "$DIR/$1" "$BASE/$2"
  # валидность: ttf начинается с 0x00010000 или 'true'
  magic="$(od -An -tx1 -N4 "$DIR/$1" | tr -d ' \n')"
  if [ "$magic" != "00010000" ] && [ "$(head -c 4 "$DIR/$1")" != "true" ]; then
    rm -f "$DIR/$1"; echo "ОШИБКА: не ttf — $1 ($2)" >&2; exit 1
  fi
  echo "скачан $1 ← $2"
}
dl g5.ttf  geist-sans/Geist-Light.ttf
dl g3.ttf  geist-sans/Geist-Regular.ttf
dl g4.ttf  geist-sans/Geist-Medium.ttf
dl g1.ttf  geist-sans/Geist-SemiBold.ttf
dl g2.ttf  geist-sans/Geist-Bold.ttf
dl gm1.ttf geist-mono/GeistMono-Regular.ttf
dl gm2.ttf geist-mono/GeistMono-Medium.ttf
ls -la "$DIR" | tail -n +2
