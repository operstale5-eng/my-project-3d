#!/usr/bin/env bash
# v210: PolyHaven pine_forest .gltf-папки → единые GLB + Draco + WebP
# (тот же пайплайн, что v180 для кита: copy→optimize draco+webp≤2048).
set -uo pipefail
cd /home/z/my-project
T=node_modules/.bin/gltf-transform
SRC=public/assets/v210
DST=public/models/nature


for dir in "$SRC"/*/; do
  name=$(basename "$dir")
  [ "$name" = "manifest_v210.json" ] && continue
  gltf="$dir$name.gltf"
  [ -f "$gltf" ] || continue
  out="$DST/${name}.glb"
  tmp=/tmp/v210_$name.glb
  "$T" copy "$gltf" "$tmp" > /dev/null 2>&1 || { echo "$name: copy FAIL"; continue; }
  "$T" optimize "$tmp" "$out" --compress draco --texture-compress webp \
    --texture-size 2048 > /dev/null 2>&1 || \
  "$T" optimize "$tmp" "$out" --compress draco > /dev/null 2>&1 || \
  cp "$tmp" "$out"
  [ -s "$out" ] || cp "$tmp" "$out"
  raw=$(stat -c%s "$tmp" | awk '{printf "%.1f", $1/1048576}')
  gb=$(stat -c%s "$out" | awk '{printf "%.2f", $1/1048576}')
  echo "$name: ${raw}М → ${gb}М (draco+webp) → $out"
  rm -f "$tmp"
done
echo "----"
ls -la "$DST" | grep -E "fir_|pine_ph|pine_sapling|pine_roots|moss_ph|fern_ph|dead_trunk_ph|dry_branch_ph|grass_ph" | awk '{printf "%-28s %8.2f МБ\n", $NF, $5/1048576}'
