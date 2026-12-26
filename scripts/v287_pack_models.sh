#!/usr/bin/env bash
# v287_pack_models.sh — конвертация 8 скачанных glTF-папок в сжатые
# GLB для игры: gltf-transform (Draco + WebP q82 ≤2048) как в v179.
# Статичные модели — Draco (все 8 без анимаций). Выход:
# public/models/props/{key}.glb + лог размеров.
set -uo pipefail
cd /home/z/my-project
T="npx --yes gltf-transform"
OUT=public/models/props
DL=_dl_v287
mkdir -p "$OUT"

pack() { # $1=ключ $2=extra-флаги
  local key="$1"
  if [ ! -f "$DL/$key/scene.gltf" ]; then echo "$key: НЕТ scene.gltf"; return 1; fi
  # вход: gltf (папка) → временный несжатый GLB
  $T copy "$DL/$key/scene.gltf" "/tmp/$key.raw.glb" 2>/dev/null || {
    echo "$key: copy FAIL"; return 1; }
  # сжатие: draco + текстуры webp (палитру не трогаем), wp38 для мелочи
  $T optimize "/tmp/$key.raw.glb" "$OUT/$key.glb" \
    --compress draco --texture-compress webp --texture-size 2048 2>&1 | tail -1 || {
    echo "$key: optimize FAIL — оставляем несжатый"
    cp "/tmp/$key.raw.glb" "$OUT/$key.glb"
  }
  rm -f "/tmp/$key.raw.glb"
  local raw_mb=$(du -sm "$DL/$key" | cut -f1)
  local out_kb=$(( $(stat -c%s "$OUT/$key.glb") / 1024 ))
  echo "$key: ${raw_mb}М → ${out_kb}КБ"
}

for key in niva_combine laz695 freight_car wall_unit soviet_tv fridge_zil mi8_amtsh water_pump; do
  pack "$key"
done
echo "=== итог ==="
ls -la "$OUT"/{niva_combine,laz695,freight_car,wall_unit,soviet_tv,fridge_zil,mi8_amtsh,water_pump}.glb 2>/dev/null | awk '{print $5, $9}'
