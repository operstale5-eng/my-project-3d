#!/usr/bin/env bash
# v249.2: пережать 4К-текстуры → 2048 (фикс вылета по VRAM)
set -uo pipefail
cd /home/z/my-project
T=node_modules/.bin/gltf-transform
FILES="items/ammo40.glb items/ammo9.glb items/ammo_old.glb items/f1.glb items/grenade_rgd_5.glb items/handheld_portable_radio.glb items/knife1.glb items/stun.glb items/walkie_talkie_baofeng.glb fresh/n178_grass.glb fresh/n178_laying-under-a-tree-with.glb fresh/n178_oak-tree-savernake-fores.glb fresh/n178_photorealistic-bush.glb fresh/n178_tree-scan-free.glb fresh/n178_twisted-birch.glb"
for f in $FILES; do
  src="public/models/$f"
  [ -f "$src" ] || { echo "SKIP $f (нет)"; continue; }
  before=$(stat -c%s "$src")
  # resize всех текстур до ≤2048 (filter linear для уменьшения), webp q85
  if $T resize "$src" "$src.tmp.glb" --width 2048 --height 2048 2>/dev/null; then
    $T webp "$src.tmp.glb" "$src.tmp2.glb" --quality 85 2>/dev/null || cp "$src.tmp.glb" "$src.tmp2.glb"
    after=$(stat -c%s "$src.tmp2.glb")
    if [ "$after" -lt "$before" ] && [ "$after" -gt 10000 ]; then
      mv "$src.tmp2.glb" "$src"
      echo "OK $f: $((before/1024))КБ → $((after/1024))КБ"
    else
      echo "ФИЛТР $f: после сжатия $((after/1024))КБ ≥ $((before/1024))КБ — оставляю исходник"
      rm -f "$src.tmp2.glb"
    fi
  else
    echo "FAIL $f (resize упал — оставляю исходник)"
  fi
  rm -f "$src.tmp.glb"
done
