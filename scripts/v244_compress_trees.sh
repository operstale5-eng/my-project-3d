#!/usr/bin/env bash
# v244 — Draco-сжатие новогодних ёлок (тот же gltf-transform optimize,
# что и compress_models_v179.sh, но без повторного пережатия текстур:
# WebP уже наложен на сборке v244_build_trees.mjs).
# Запуск: bash scripts/v244_compress_trees.sh <rawDir> <outDir>
set -uo pipefail
cd /home/z/my-project
RAW="${1:?rawDir}"
OUT="${2:?outDir}"
T=node_modules/.bin/gltf-transform
mkdir -p "$OUT"
for name in fir_pack xmas_tree; do
  "$T" optimize "$RAW/$name.glb" "$OUT/$name.glb" \
    --compress draco --texture-compress false \
    --simplify false --weld true --join true --join-meshes false --join-named false \
    --flatten true --instance false --palette false --prune true 2>&1 \
    | grep -Ev "^$" | tail -4 | cut -c1-160
  printf "%-14s %9s байт → %9s байт\n" "$name" "$(stat -c%s "$RAW/$name.glb")" "$(stat -c%s "$OUT/$name.glb" 2>/dev/null || echo 0)"
done
