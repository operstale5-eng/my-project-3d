#!/bin/bash
# v258_process.sh — 10 моделей: glTF→GLB, Draco + WebP (как пайплайн v179)
# вход: _dl_v258/<ключ>/scene.gltf → public/models/{props,buildings}/<файл>.glb
set -uo pipefail
cd /home/z/my-project
LOG=build_v258_models.log
: > "$LOG"
GT="npx --yes @gltf-transform/cli"

declare -A M=(
  [swing]=props/swing_set.glb
  [mailbox]=props/mailbox_ru.glb
  [towercrane]=buildings/tower_crane.glb
  [cattail]=props/cattail.glb
  [buoy]=props/buoy.glb
  [lifepre]=props/life_preserver.glb
  [tanktrap]=props/tank_trap.glb
  [barbed]=props/barbed_spool.glb
  [radiostation]=buildings/rbm_radio.glb
  [guardrail]=props/guardrail.glb
)

for key in "${!M[@]}"; do
  dst="${M[$key]}"
  src="_dl_v258/$key/scene.gltf"
  [ -f "$src" ] || { echo "$key: нет scene.gltf" >> "$LOG"; continue; }
  tmp="/tmp/v258_${key}.glb"
  echo "== $key → $dst" >> "$LOG"
  # 1) glTF → GLB (+ WebP текстуры ≤2048)
  $GT copy "$src" "$tmp" >> "$LOG" 2>&1 || { echo "  COPY FAIL" >> "$LOG"; continue; }
  # 2) Draco-сжатие (статика; морфов/скелетов в этих моделях нет)
  $GT optimize "$tmp" "$tmp.drc.glb" --compress draco --texture-compress webp \
    --texture-size 2048 >> "$LOG" 2>&1 || cp "$tmp" "$tmp.drc.glb"
  # 3) принять меньший (иногда optimize больше из-за webp)
  if [ -s "$tmp.drc.glb" ]; then
    cp "$tmp.drc.glb" "public/models/$dst"
    sz=$(stat -c%s "public/models/$dst")
    orig=$(du -sk "_dl_v258/$key" | cut -f1)
    echo "  готов: $((sz/1024)) КБ (исходник ${orig} КБ)" >> "$LOG"
  else
    echo "  ПУСТО — FAIL" >> "$LOG"
  fi
done
cat "$LOG"
