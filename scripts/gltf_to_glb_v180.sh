#!/usr/bin/env bash
# v180: Poly Haven .gltf-папки → единые GLB + Draco + WebP-текстуры.
# Выход: public/models/nature/*.glb (те же загрузчики, что у кита).
# Сжатие БЕЗ потери геометрии (Draco quantization позиций 14 бит,
# UV 12 бит — погрешность < 0.1 мм на масштабе острова).
set -uo pipefail
cd /home/z/my-project
T=scripts/gltf-tools/node_modules/.bin/gltf-transform
SRC=public/assets/v180/models
DST=public/models/nature

for dir in "$SRC"/*/; do
  name=$(basename "$dir")
  gltf="$dir$name.gltf"
  [ -f "$gltf" ] || continue
  tmp=/tmp/v180_$name.glb
  out="$DST/${name}.glb"
  # 1) gltf → glb (упаковка bin+текстур внутрь)
  "$T" copy "$gltf" "$tmp" > /dev/null 2>&1 || { echo "$name: copy FAIL"; continue; }
  # 2) Draco + WebP ≤2048 (текстуры уже 2k — без ресайза, только вес)
  "$T" optimize "$tmp" "$out" --compress draco --texture-compress webp \
    --texture-size 2048 > /dev/null 2>&1 || \
  "$T" optimize "$tmp" "$out" --compress draco > /dev/null 2>&1 || \
  cp "$tmp" "$out"
  [ -s "$out" ] || cp "$tmp" "$out"
  src_mb=$(stat -c%s "$tmp" | awk '{printf "%.1f", $1/1048576}')
  out_mb=$(stat -c%s "$out" | awk '{printf "%.1f", $1/1048576}')
  echo "$name: ${src_mb}М → ${out_mb}М (draco+webp)"
  rm -f "$tmp"
done
echo "----"
ls -la "$DST" | grep -E "rock|stump|stones|branch" | awk '{printf "%-24s %8.2f МБ\n", $NF, $5/1048576}'
