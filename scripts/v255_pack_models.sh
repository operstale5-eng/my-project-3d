#!/usr/bin/env bash
# v255_pack_models.sh — 6 моделей Sketchfab: glTF → GLB (Draco + текстуры
# WebP ≤2048, как в пайплайне v179). Вход /tmp/sf_dl/<key>/scene.gltf,
# выход public/models/props/<name>.glb (+ копия .done, как у остальных).
set -uo pipefail
cd /home/z/my-project
GT=node_modules/.bin/gltf-transform

declare -A DEST=(
  [lamp]=street_lamp_sf.glb
  [hay1]=hay_bale_a_sf.glb
  [hay2]=hay_bale_b_sf.glb
  [pylon]=pylon_sf.glb
  [tanks]=storage_tanks_sf.glb
  [lighthouse]=lighthouse_kit_sf.glb
)

for k in "${!DEST[@]}"; do
  src=/tmp/sf_dl/$k/scene.gltf
  [ -f "$src" ] || { echo "[$k] нет scene.gltf"; continue; }
  out=public/models/props/${DEST[$k]}
  tmp=/tmp/sf_dl/$k/pack.glb
  # 1) glTF → GLB
  $GT copy "$src" "$tmp" 2>/dev/null || { echo "[$k] copy FAIL"; continue; }
  # 2) Draco + WebP
  $GT optimize "$tmp" "$tmp.d.glb" --compress draco --texture-compress webp \
    --texture-size 2048 2>/dev/null || $TF=$?; \
  if [ -s "$tmp.d.glb" ]; then mv "$tmp.d.glb" "$out"; else cp "$tmp" "$out"; echo "[$k] Draco FAIL — несжатый"; fi
  touch "$out.done"
  sz=$(awk -v s="$(stat -c%s "$out")" 'BEGIN{printf "%.2f", s/1048576}')
  echo "[$k] → ${DEST[$k]} ${sz} МБ"
done
