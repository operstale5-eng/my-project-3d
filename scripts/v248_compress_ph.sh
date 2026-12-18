#!/bin/bash
# v248_compress_ph.sh — сжатие моделей PolyHaven для игры (v248).
# fir_ph: 7М трис/486МБ → weld+simplify 4%+draco+webp (как v210 fir_tree).
# Остальные 5: optimize draco+webp (пайплайн v179).
set -euo pipefail
G=/home/z/my-project/node_modules/.bin/gltf-transform
NAT=/home/z/my-project/public/models/nature
PROPS=/home/z/my-project/public/models/props
ITEMS=/home/z/my-project/public/models/items
mkdir -p /tmp/v248ph

echo "=== [1/6] fir_ph (ёлка-герой): weld + simplify 4% ==="
$G copy "$NAT/fir_ph.glb" /tmp/v248ph/fir.glb
$G weld /tmp/v248ph/fir.glb /tmp/v248ph/fir.glb
$G simplify /tmp/v248ph/fir.glb /tmp/v248ph/fir.glb --ratio 0.04 --error 0.001
$G optimize /tmp/v248ph/fir.glb "$NAT/fir_ph.glb" --compress draco --texture-compress webp
rm -f /tmp/v248ph/fir.glb

echo "=== [2-6] мелкие: optimize draco + webp ==="
for src in "$PROPS/fire_hydrant_ph.glb" "$PROPS/road_barrier_ph.glb" "$PROPS/security_camera_ph.glb" "$ITEMS/military_crate_ph.glb" "$ITEMS/long_life_food_ph.glb"; do
  tmp=/tmp/v248ph/$(basename "$src")
  $G copy "$src" "$tmp"
  $G optimize "$tmp" "$src" --compress draco --texture-compress webp
  rm -f "$tmp"
done

echo "=== итог ==="
ls -la "$NAT/fir_ph.glb" "$PROPS"/*_ph.glb "$ITEMS"/*_ph.glb | awk '{printf "%.1f МБ  %s\n", $5/1048576, $9}'
