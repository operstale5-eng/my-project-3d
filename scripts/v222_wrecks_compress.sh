#!/usr/bin/env bash
# v222: сжатие wreck-сканов для игры (как v179.2: Draco + WebP q ≤2048)
# Сканы 45-96МБ → цель ~2-6МБ каждая.
set -uo pipefail
cd /home/z/my-project
T=node_modules/.bin/gltf-transform
SRC=/tmp/v222_wrecks
DST=public/models/wrecks
TMP=/tmp/v222_compress
mkdir -p "$DST" "$TMP"

declare -A FILES=(
  [wreck_sedan_burnt]='916b51c7e5644eb2a6c9b3797ebb08cf'   # Destroyed Car 07 (Raw Scan)
  [wreck_hatch_rusted]='483fe7f26336463fba66638ca4200c5a'   # Destroyed Car 03 (Raw Scan)
  [wreck_sedan_flat]='31b37f29fa824bff9f49a8691b962042'     # Destroyed Car 1 (Raw Scan)
  [wreck_pair_stack]='d4dcc5c38fee489094ce595722243259'     # Destroyed Cars (пара)
  [wreck_sedan_crushed]='222688561ba74a638c51a8af36ad0255'  # Destroyed Car 06 (Raw Scan)
)

total_src=0
total_dst=0
for name in "${!FILES[@]}"; do
  uid="${FILES[$name]}"
  src="$SRC/$uid.glb"
  out="$DST/$name.glb"
  [ -s "$out" ] && { echo "  cache $name"; continue; }
  tmp="$TMP/$name.glb"
  # 1) fix_glb (безопасен для здоровых)
  python3 scripts/fix_glb_v179.py "$src" "$tmp" 2>&1 || cp "$src" "$tmp"
  # 2) Draco + WebP ≤2048 (статика, анимаций нет)
  "$T" optimize "$tmp" "$out" --compress draco --texture-compress webp --texture-size 2048 2>&1 || \
  "$T" optimize "$tmp" "$out" --compress draco 2>&1 || cp "$src" "$out"
  [ -s "$out" ] || cp "$src" "$out"
  s1=$(stat -c%s "$src"); s2=$(stat -c%s "$out")
  total_src=$((total_src+s1)); total_dst=$((total_dst+s2))
  printf "%-26s %6sM → %5sM\n" "$name" "$((s1/1048576))" "$((s2/1048576))"
  rm -f "$tmp"
done
echo "ИТОГО: $((total_src/1048576))M → $((total_dst/1048576))M"
ls -la "$DST"
