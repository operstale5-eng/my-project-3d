#!/bin/bash
# v250_compress.sh — сжатие 3 моделей sf_raw/v250 → public/models/vehicles
# c17: анимированная (складывание грузовой рампы) → ТОЛЬКО webp-текстуры
#      (Draco не дружит с анимационными кривыми three.js), simplify нельзя
# polaris_850: 114К трис → simplify 40% + draco
# hm_airplane: 114К трис → simplify 40% + draco (лёгкий дельталёт)
set -uo pipefail
G=/home/z/my-project/node_modules/.bin/gltf-transform
SRC=/home/z/my-project/sf_raw/v250
M=/home/z/my-project/public/models
TMP=/tmp/v250c
mkdir -p $TMP $M/vehicles

# статика: simplify + draco + webp
for spec in "hm_airplane:0.4" "polaris_850:0.4"; do
  key="${spec%%:*}"; simp="${spec##*:}"
  in="$SRC/$key.glb"; out="$M/vehicles/$key.glb"; tmp="$TMP/$key.glb"
  cp "$in" "$tmp"
  $G simplify "$tmp" "$tmp" --ratio "$simp" --error 0.001 >/dev/null 2>&1 || echo "[simplify fail] $key"
  if $G optimize "$tmp" "$out" --compress draco --texture-compress webp >/dev/null 2>&1; then
    printf "[ok] %-12s %6.1f → %6.2f МБ\n" "$key" "$(echo "scale=1;$(stat -c%s "$in")/1048576"|bc)" "$(echo "scale=2;$(stat -c%s "$out")/1048576"|bc)"
  else
    echo "[DRACO FAIL] $key — без draco"
    $G optimize "$tmp" "$out" --texture-compress webp >/dev/null 2>&1 && echo "[ok-noDraco] $key" || { cp "$in" "$out"; echo "[копия] $key"; }
  fi
done

# анимированный C-17: только webp
key=c17
in="$SRC/$key.glb"; out="$M/vehicles/$key.glb"; tmp="$TMP/$key.glb"
cp "$in" "$tmp"
if $G optimize "$tmp" "$out" --texture-compress webp >/dev/null 2>&1; then
  printf "[ok-anim] %-12s %6.1f → %6.2f МБ\n" "$key" "$(echo "scale=1;$(stat -c%s "$in")/1048576"|bc)" "$(echo "scale=2;$(stat -c%s "$out")/1048576"|bc)"
else
  cp "$in" "$out"; echo "[без сжатия] $key"
fi
ls -la $M/vehicles/ | grep -E "c17|hm_|polaris"
