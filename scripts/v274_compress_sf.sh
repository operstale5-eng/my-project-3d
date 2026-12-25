#!/usr/bin/env bash
# v274_compress_sf.sh — сжать 7 моделей, скачанных со Sketchfab (v274):
# парашют + 3 шлема + 3 жилета. По конвейеру v179 (Draco статик + WebP ≤2048),
# но сжатие IN-PLACE (public/models/<dir>/): эти модели грузит игра,
# desktop-web их просто копирует.
# Тяжёлые (CVC 75М, Combat Vest 123М) — с доп.даунскейлом текстур до 1024.
set -uo pipefail
cd /home/z/my-project

T=scripts/gltf-tools/node_modules/.bin/gltf-transform
[ -x "$T" ] || { echo "gltf-transform нет"; exit 1; }

compress() { # $1=src $2=dst $3=texsize
  local src=$1 dst=$2 ts=$3
  "$T" optimize "$src" "$dst" --compress draco --texture-compress webp --texture-size "$ts" 2>/dev/null || \
  "$T" optimize "$src" "$dst" --compress draco 2>/dev/null || \
  "$T" optimize "$src" "$dst" --texture-compress webp --texture-size "$ts" 2>/dev/null || \
  cp "$src" "$dst"
  [ -s "$dst" ] || cp "$src" "$dst"
}

declare -A FILES=(
  [public/models/props/parachute.glb]=2048
  [public/models/equipment/helmet_k6_3.glb]=2048
  [public/models/equipment/helmet_mich2001.glb]=2048
  [public/models/equipment/helmet_cvc.glb]=1024
  [public/models/equipment/vest_6b5.glb]=2048
  [public/models/equipment/vest_combat.glb]=1024
  [public/models/equipment/vest_military.glb]=2048
)

for src in "${!FILES[@]}"; do
  rel="${src#public/models/}"
  before=$(( $(stat -c%s "$src") / 1048576 + 1 ))
  tmp=/tmp/v274-$(basename "$src")
  compress "$src" "$tmp" "${FILES[$src]}"
  mv "$tmp" "$src"
  after=$(( ( $(stat -c%s "$src") + 1048575 ) / 1048576 ))
  printf '%-28s %4dМ → %3dМ\n' "$rel" "$before" "$after"
done
echo "===="
du -sh public/models/equipment public/models/props/parachute.glb
